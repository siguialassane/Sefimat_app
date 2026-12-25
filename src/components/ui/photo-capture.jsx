import { useState, useRef, useCallback, useEffect } from "react";
import imageCompression from "browser-image-compression";
import { Camera, Upload, X, RefreshCw, Check, Loader2 } from "lucide-react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

// Taille maximale avant compression (3MB)
const MAX_SIZE_MB = 3;
const MAX_SIZE_BYTES = 150 * 1024;

// Options de compression
const compressionOptions = {
    maxSizeMB: 0.18, // Compresser jusqu'à 180 Ko max
    maxWidthOrHeight: 800, // Résolution max
    initialQuality: 0.82,
    useWebWorker: true,
    fileType: "image/jpeg",
};

/**
 * Composant PhotoCapture - Capture photo via webcam/caméra mobile ou upload
 * @param {Object} props
 * @param {Function} props.onPhotoCapture - Callback appelé avec le fichier compressé
 * @param {string} props.existingPhoto - URL de la photo existante (optionnel)
 * @param {string} props.className - Classes CSS additionnelles
 * @param {boolean} props.required - Champ obligatoire
 */
export function PhotoCapture({ onPhotoCapture, existingPhoto, className, required = true }) {
    const [preview, setPreview] = useState(existingPhoto || null);
    const [isWebcamActive, setIsWebcamActive] = useState(false);
    const [isWebcamReady, setIsWebcamReady] = useState(false);
    const [isCompressing, setIsCompressing] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [error, setError] = useState(null);

    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const fileInputRef = useRef(null);

    // Détecter si on est sur mobile
    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent));
        };
        checkMobile();
        window.addEventListener("resize", checkMobile);
        return () => window.removeEventListener("resize", checkMobile);
    }, []);

    // Nettoyer le stream webcam au démontage
    useEffect(() => {
        return () => {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
            }
        };
    }, []);

    // Effet pour initialiser la webcam quand le composant vidéo est rendu
    useEffect(() => {
        if (isWebcamActive && videoRef.current && streamRef.current) {
            videoRef.current.srcObject = streamRef.current;
            videoRef.current.onloadedmetadata = () => {
                videoRef.current.play()
                    .then(() => setIsWebcamReady(true))
                    .catch(err => {
                        console.error("Erreur lecture vidéo:", err);
                        setIsWebcamReady(true); // Continuer quand même
                    });
            };
        }
    }, [isWebcamActive]);

    // Compresser l'image si nécessaire
    const compressImage = async (file) => {
        if (file.size <= MAX_SIZE_BYTES) {
            return file; // Pas besoin de compresser
        }

        setIsCompressing(true);
        try {
            const compressedFile = await imageCompression(file, {
                ...compressionOptions,
                useWebWorker: !isMobile,
            });
            console.log(`Image compressée: ${(file.size / 1024 / 1024).toFixed(2)}MB -> ${(compressedFile.size / 1024 / 1024).toFixed(2)}MB`);
            return new File([compressedFile], `photo_${Date.now()}.jpg`, {
                type: "image/jpeg",
                lastModified: Date.now(),
            });
        } catch (err) {
            console.error("Erreur compression:", err);
            throw new Error("Impossible de compresser l'image");
        } finally {
            setIsCompressing(false);
        }
    };

    // Gérer l'upload de fichier
    const handleFileUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            setError("Veuillez sélectionner une image valide");
            return;
        }

        setError(null);
        setIsCompressing(true);
        try {
            const compressedFile = await compressImage(file);
            const previewUrl = URL.createObjectURL(compressedFile);
            setPreview(previewUrl);
            onPhotoCapture(compressedFile);
        } catch (err) {
            setError(err.message);
        } finally {
            setIsCompressing(false);
        }
    };

    // Ouvrir le sélecteur de fichier directement
    const openFilePicker = () => {
        if (fileInputRef.current) {
            fileInputRef.current.click();
        }
    };

    // Démarrer la webcam (desktop)
    const startWebcam = async () => {
        setError(null);
        setIsWebcamReady(false);

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: "user",
                    width: { ideal: 640 },
                    height: { ideal: 480 }
                }
            });
            streamRef.current = stream;
            // D'abord activer l'affichage, le useEffect s'occupera du reste
            setIsWebcamActive(true);
        } catch (err) {
            console.error("Erreur webcam:", err);
            let errorMessage = "Impossible d'accéder à la caméra.";

            if (err.name === 'NotAllowedError') {
                errorMessage = "Permission refusée. Veuillez autoriser l'accès à la caméra dans les paramètres du navigateur.";
            } else if (err.name === 'NotFoundError') {
                errorMessage = "Aucune caméra détectée sur cet appareil.";
            } else if (err.name === 'NotReadableError') {
                errorMessage = "La caméra est déjà utilisée par une autre application.";
            } else if (err.name === 'OverconstrainedError') {
                errorMessage = "La résolution demandée n'est pas supportée par votre caméra.";
            }

            setError(errorMessage);
        }
    };

    // Arrêter la webcam
    const stopWebcam = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setIsWebcamActive(false);
        setIsWebcamReady(false);
    }, []);

    // Capturer depuis la webcam
    const captureFromWebcam = async () => {
        if (!videoRef.current || !canvasRef.current) return;

        const video = videoRef.current;
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");

        // S'assurer que la vidéo a des dimensions valides
        if (video.videoWidth === 0 || video.videoHeight === 0) {
            setError("La vidéo n'est pas encore prête. Réessayez.");
            return;
        }

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        context.drawImage(video, 0, 0);

        canvas.toBlob(async (blob) => {
            if (!blob) {
                setError("Erreur lors de la capture de l'image.");
                return;
            }

            const file = new File([blob], `photo_${Date.now()}.jpg`, { type: "image/jpeg" });

            try {
                setIsCompressing(true);
                const compressedFile = await compressImage(file);
                const previewUrl = URL.createObjectURL(compressedFile);
                setPreview(previewUrl);
                onPhotoCapture(compressedFile);
                stopWebcam();
            } catch (err) {
                setError(err.message);
            } finally {
                setIsCompressing(false);
            }
        }, "image/jpeg", 0.82);
    };

    // Supprimer la photo
    const removePhoto = () => {
        setPreview(null);
        onPhotoCapture(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    return (
        <div className={cn("flex flex-col gap-3", className)}>
            {/* Canvas caché pour la capture */}
            <canvas ref={canvasRef} className="hidden" />

            {/* Input file caché */}
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
            />

            {/* Prévisualisation ou zone de capture */}
            <div className="relative">
                {preview ? (
                    // Affichage de la photo capturée
                    <div className="relative group">
                        <div className="w-full max-w-sm aspect-square mx-auto rounded-xl overflow-hidden border-2 border-primary/30 shadow-lg">
                            <img
                                src={preview}
                                alt="Photo du participant"
                                className="w-full h-full object-cover"
                            />
                        </div>
                        {/* Boutons d'action sur la photo */}
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 rounded-xl">
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={removePhoto}
                                className="gap-1"
                            >
                                <X className="h-4 w-4" />
                                Supprimer
                            </Button>
                        </div>
                        {/* Badge de confirmation */}
                        <div className="absolute -top-2 -right-2 h-8 w-8 rounded-full bg-primary flex items-center justify-center shadow-md">
                            <Check className="h-5 w-5 text-white" />
                        </div>
                    </div>
                ) : isWebcamActive ? (
                    // Mode webcam actif - Vidéo + Boutons en dessous
                    <div className="flex flex-col gap-4">
                        <div className="relative w-full aspect-[4/3] mx-auto rounded-xl overflow-hidden border-2 border-primary shadow-lg bg-black">
                            <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                className="w-full h-full object-cover"
                                style={{ transform: 'scaleX(-1)' }} // Effet miroir
                            />
                            {/* Indicateur de chargement si pas prêt */}
                            {!isWebcamReady && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                                    <Loader2 className="h-10 w-10 text-white animate-spin" />
                                </div>
                            )}
                            {/* Overlay avec guide visage */}
                            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                                <div className="w-40 h-52 border-2 border-white/40 rounded-full" />
                            </div>
                        </div>
                        {/* Boutons EN DESSOUS de la vidéo */}
                        <div className="flex justify-center gap-3">
                            <Button
                                type="button"
                                onClick={captureFromWebcam}
                                className="gap-2 h-12 px-8 shadow-lg"
                                disabled={isCompressing || !isWebcamReady}
                            >
                                {isCompressing ? (
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                ) : (
                                    <Camera className="h-5 w-5" />
                                )}
                                Capturer la photo
                            </Button>
                            <Button
                                type="button"
                                variant="destructive"
                                className="h-12 px-6"
                                onClick={stopWebcam}
                            >
                                <X className="h-5 w-5 mr-2" />
                                Annuler
                            </Button>
                        </div>
                    </div>
                ) : (
                    // Zone de sélection (pas de photo)
                    <div className="w-full max-w-sm aspect-square mx-auto rounded-xl border-2 border-dashed border-border-light dark:border-border-dark bg-gray-50 dark:bg-gray-800/50 flex flex-col items-center justify-center gap-4 p-6 transition-colors hover:border-primary/50">
                        <div className="h-20 w-20 rounded-full bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
                            <Camera className="h-10 w-10 text-gray-400" />
                        </div>
                        <p className="text-sm text-text-secondary dark:text-gray-400 text-center">
                            {required ? "Photo obligatoire" : "Photo (optionnelle)"}
                        </p>
                    </div>
                )}
            </div>

            {/* Message d'erreur */}
            {error && (
                <p className="text-red-500 text-sm text-center">{error}</p>
            )}

            {/* Indicateur de compression */}
            {isCompressing && (
                <div className="flex items-center justify-center gap-2 text-sm text-text-secondary">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Traitement en cours...
                </div>
            )}

            {/* Boutons d'action (si pas de photo et pas de webcam) */}
            {!preview && !isWebcamActive && (
                <div className="flex flex-col gap-2 justify-center">
                    {isMobile ? (
                        // Mode mobile: Selfie, Caméra arrière, et Galerie
                        <>
                            <div className="flex gap-2">
                                {/* Bouton Selfie (caméra frontale) */}
                                <label className="cursor-pointer flex-1">
                                    <input
                                        type="file"
                                        accept="image/*"
                                        capture="user"
                                        onChange={handleFileUpload}
                                        className="hidden"
                                    />
                                    <Button type="button" variant="outline" className="gap-2 w-full pointer-events-none">
                                        <Camera className="h-4 w-4" />
                                        Selfie
                                    </Button>
                                </label>
                                {/* Bouton Caméra arrière */}
                                <label className="cursor-pointer flex-1">
                                    <input
                                        type="file"
                                        accept="image/*"
                                        capture="environment"
                                        onChange={handleFileUpload}
                                        className="hidden"
                                    />
                                    <Button type="button" variant="default" className="gap-2 w-full pointer-events-none">
                                        <Camera className="h-4 w-4" />
                                        Photo
                                    </Button>
                                </label>
                            </div>
                            {/* Bouton Galerie */}
                            <Button
                                type="button"
                                variant="outline"
                                className="gap-2 w-full"
                                onClick={openFilePicker}
                            >
                                <Upload className="h-4 w-4" />
                                Choisir depuis la galerie
                            </Button>
                        </>
                    ) : (
                        // Mode desktop: webcam + upload
                        <>
                            <Button
                                type="button"
                                onClick={startWebcam}
                                className="gap-2"
                            >
                                <Camera className="h-4 w-4" />
                                Utiliser la webcam
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                className="gap-2"
                                onClick={openFilePicker}
                            >
                                <Upload className="h-4 w-4" />
                                Télécharger une photo
                            </Button>
                        </>
                    )}
                </div>
            )}

            {/* Bouton pour changer la photo */}
            {preview && (
                <div className="flex justify-center">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={removePhoto}
                        className="gap-2"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Changer la photo
                    </Button>
                </div>
            )}
        </div>
    );
}
