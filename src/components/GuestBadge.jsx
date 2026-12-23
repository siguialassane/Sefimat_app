export function GuestBadge({ member, badgeRef }) {
    const name = `${member.nom} ${member.prenom}`;

    return (
        <div ref={badgeRef} style={{ width: 350, height: 493, position: "relative", overflow: "hidden", background: "white", fontFamily: "Arial, sans-serif" }}>
            <img src="/images/badge-invites.png" alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
            <div style={{ position: "absolute", left: "28.2%", top: "34.2%", width: "44%", height: "34%", overflow: "hidden", borderRadius: 7 }}>
                {member.photo_url && <img src={member.photo_url} alt={`Photo de ${name}`} crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 20%" }} />}
            </div>
            <div style={{ position: "absolute", inset: "89% 5% 1%", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 2, textAlign: "center", lineHeight: 1.1, color: "#24170e" }}>
                <strong style={{ maxWidth: "100%", overflowWrap: "anywhere", fontSize: name.length > 60 ? 11 : name.length > 35 ? 14 : 18, textTransform: "uppercase" }}>{name}</strong>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#933311" }}>{member.fonction}</span>
            </div>
        </div>
    );
}
