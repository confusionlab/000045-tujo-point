let creatingAudioDocument = null;

async function ensureAudioDocument() {
  if (!creatingAudioDocument) {
    creatingAudioDocument = (async () => {
      const contexts = await chrome.runtime.getContexts({
        contextTypes: ["OFFSCREEN_DOCUMENT"],
        documentUrls: [chrome.runtime.getURL("audio.html")]
      });
      if (contexts.length === 0) {
        await chrome.offscreen.createDocument({
          url: "audio.html",
          reasons: ["AUDIO_PLAYBACK"],
          justification: "Play the TuJo break notification without relying on YouTube's media policy."
        });
      }
    })().finally(() => { creatingAudioDocument = null; });
  }
  await creatingAudioDocument;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== "tujo-audio-worker" || message.type !== "play-meow") {
    return false;
  }
  if (sender.id !== chrome.runtime.id || !Number.isInteger(message.index) ||
      message.index < 1 || message.index > 5) {
    sendResponse({ ok: false });
    return false;
  }
  (async () => {
    await ensureAudioDocument();
    return await chrome.runtime.sendMessage({
      target: "tujo-audio-document", type: "play-meow", index: message.index
    });
  })().then(
    result => sendResponse({ ok: result?.ok === true }),
    error => {
      console.warn("TuJo notification audio failed:", error);
      sendResponse({ ok: false });
    }
  );
  return true;
});
