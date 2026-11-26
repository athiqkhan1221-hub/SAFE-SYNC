/**
 * Web Speech API voice guidance utility.
 * Gracefully degrades when speechSynthesis is unavailable.
 */

export function isVoiceSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopVoiceGuidance() {
  if (!isVoiceSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore browser speech errors
  }
}

export function speakVoicePrompt(text, { enabled = true, interrupt = false } = {}) {
  if (!enabled || !text || !isVoiceSupported()) return false;
  try {
    if (interrupt) {
      window.speechSynthesis.cancel();
    }
    const utterance = new window.SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
