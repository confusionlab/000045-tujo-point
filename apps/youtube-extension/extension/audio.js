let activeSound = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== "tujo-audio-document" || message.type !== "play-meow") {
    return false;
  }
  if (sender.id !== chrome.runtime.id || !Number.isInteger(message.index) ||
      message.index < 1 || message.index > 5) {
    sendResponse({ ok: false });
    return false;
  }
  activeSound?.pause();
  const sound = new Audio(chrome.runtime.getURL(`meow/${message.index}.mp3`));
  sound.volume = 0.95;
  activeSound = sound;
  const clear = () => { if (activeSound === sound) activeSound = null; };
  sound.addEventListener("ended", clear, { once: true });
  sound.addEventListener("error", clear, { once: true });
  Promise.resolve(sound.play()).then(
    () => sendResponse({ ok: true }),
    () => { clear(); sendResponse({ ok: false }); }
  );
  return true;
});
