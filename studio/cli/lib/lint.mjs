// Safety / integrity tripwire over narration, on-screen text and reveal text (safety-and-editorial-integrity.md §7).
// Every hit must be fixed or justified in safetyReview.notes. This is a tripwire, not a substitute for judgement.
const RULES = [
  { id: "clock-time", why: "clock times read as an attack/operation timeline", re: /\b([01]?\d|2[0-3])[:.][0-5]\d\b|\b\d{1,2}\s*(baje|am|pm|a\.m\.|p\.m\.|hrs|hours)\b/i },
  { id: "weapon-model", why: "weapon makes/models are not allowed", re: /\b(ak-?\s?47|ak-?\s?56|ak-?\s?74|insas|m-?16|m4a1|ar-?15|glock|uzi|mp-?5|rpg|rdx|pe-?4|semtex|c-?4|tnt|ied|grenade|kalashnikov|dragunov|sniper rifle|carbine|lmg|hmg|bofors gun)\b/i },
  { id: "tactics", why: "tactical vocabulary — keep it broad, non-operational", re: /\b(entry point|breach(ed|ing)?|flank(ed|ing)?|ambush(ed)?|room[- ]by[- ]room|kill zone|target(ed|ing)? (list|package)|infiltrat(e|ion) route|exfil|safe ?house|vulnerab(le|ility)|blind spot|rules of engagement|firing position|sniper position)\b/i },
  { id: "graphic", why: "graphic language", re: /\b(blood(y|ied)?|gore|beheaded|dismember\w*|mutilat\w*|corpses?|khoon|laash(ein)?|chithde)\b/i },
  { id: "dehumanising", why: "dehumanising or taunting language", re: /\b(dushman ko sabak|cockroach|vermin|animals|janwar|kaafir|traitors? all|sab ke sab)\b/i },
  { id: "dialogue-marker", why: "possible invented dialogue — direct quotes need kind:\"quote\" + quoteSourceId", re: /["“”]|\b(ne kaha|ne bola|said,|shouted|chillaye)\b/i },
  { id: "superlative", why: "superlatives must be sourced and attributed", re: /\b(first ever|only ever|greatest|deadliest|most dangerous|duniya ka sabse|sabse bada|sabse khatarnak|never before)\b/i },
];

export const lintText = (text) => RULES.filter((r) => r.re.test(text)).map((r) => ({ rule: r.id, why: r.why, match: text.match(r.re)[0] }));

export const lintEpisode = (ep) => {
  const hits = [];
  for (const l of ep.script?.lines ?? []) for (const h of lintText(l.text)) {
    if (h.rule === "dialogue-marker" && l.kind === "quote" && l.quoteSourceId) continue;
    hits.push({ where: `script ${l.lineId}`, ...h });
  }
  for (const s of ep.storyboard?.shots ?? []) if (s.onScreenText) for (const h of lintText(s.onScreenText.text)) hits.push({ where: `shot ${s.shotId} onScreenText`, ...h });
  for (const k of ["name", "designationAtTime", "idLine"]) if (ep.reveal?.[k]) for (const h of lintText(ep.reveal[k])) hits.push({ where: `reveal.${k}`, ...h });
  return hits;
};
