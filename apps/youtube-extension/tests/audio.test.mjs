import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const workerSource = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
const audioSource = await readFile(new URL("../extension/audio.js", import.meta.url), "utf8");

function worker({ failCreation = false } = {}) {
  let listener;
  let creations = 0;
  let exists = false;
  const forwarded = [];
  const chrome = {
    runtime: {
      id: "tujo-test",
      getURL: path => `chrome-extension://tujo-test/${path}`,
      getContexts: async () => exists ? [{}] : [],
      sendMessage: async message => { forwarded.push(message); return { ok: true }; },
      onMessage: { addListener: value => { listener = value; } }
    },
    offscreen: {
      createDocument: async options => {
        creations++;
        assert.deepEqual(Array.from(options.reasons), ["AUDIO_PLAYBACK"]);
        if (failCreation) throw new Error("audio unavailable");
        await new Promise(resolve => setTimeout(resolve, 10));
        exists = true;
      }
    }
  };
  vm.runInNewContext(workerSource, { chrome, console: { warn() {} } });
  const send = (index, id = chrome.runtime.id) => new Promise(resolve => {
    listener({ target: "tujo-audio-worker", type: "play-meow", index }, { id }, resolve);
  });
  return { send, forwarded, creations: () => creations, closeDocument: () => { exists = false; } };
}

test("concurrent break notifications share one offscreen document", async () => {
  const instance = worker();
  const results = await Promise.all([instance.send(1), instance.send(5)]);
  assert.ok(results.every(result => result.ok));
  assert.equal(instance.creations(), 1);
  assert.deepEqual(instance.forwarded.map(message => message.index), [1, 5]);
});

test("closed audio documents are recreated on the next notification", async () => {
  const instance = worker();
  await instance.send(1);
  instance.closeDocument();
  await instance.send(2);
  assert.equal(instance.creations(), 2);
});

test("invalid sound IDs and outside senders cannot request playback", async () => {
  const instance = worker();
  for (const index of [0, 6, "../private-file", 1.5]) {
    assert.equal((await instance.send(index)).ok, false);
  }
  assert.equal((await instance.send(1, "other-extension")).ok, false);
  assert.equal(instance.creations(), 0);
});

test("audio-context failures return a failure so the content script can fall back", async () => {
  const instance = worker({ failCreation: true });
  assert.equal((await instance.send(1)).ok, false);
  assert.equal((await instance.send(1)).ok, false);
  assert.equal(instance.creations(), 2);
});

test("notification playback leaves the YouTube player untouched and replaces previous sound", async () => {
  let listener;
  const sounds = [];
  class FakeAudio {
    constructor(url) { this.url = url; this.paused = false; sounds.push(this); }
    addEventListener() {}
    pause() { this.paused = true; }
    play() { return Promise.resolve(); }
  }
  const chrome = { runtime: { id: "tujo-test", getURL: path => path,
    onMessage: { addListener: value => { listener = value; } } } };
  vm.runInNewContext(audioSource, { chrome, Audio: FakeAudio });
  const send = index => new Promise(resolve => {
    listener({ target: "tujo-audio-document", type: "play-meow", index }, { id: "tujo-test" }, resolve);
  });
  assert.equal((await send(3)).ok, true);
  assert.equal((await send(4)).ok, true);
  assert.equal(sounds[0].url, "meow/3.mp3");
  assert.equal(sounds[0].paused, true);
  assert.equal(sounds[1].volume, 0.95);
});
