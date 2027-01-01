/**
 * Имя записи считается из самой фразы (FNV-1a). Поменяли текст — имя другое, и старый голос
 * под новыми словами не прозвучит. Этой же функцией пользуется scripts/voices.mjs.
 */
export function voiceFile(who: string, text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `voice/${who}-${h.toString(16).padStart(8, '0')}.mp3`;
}
