// Our own painted pictures for the emojis. E-readers have no emoji font.
// The code keeps the emojis as names. el() in ui.js shows the picture instead.
// Each picture is art/icons/<code points>.webp. Keys have no variation selector (U+FE0F).

export const ICONS = new Set(`
  🔍 🎉 😞 🔑 💀 📖 🚪 🪟 💞 💡 👤 📜 👑 🏹 🌙 🌊 ⭐ ↔ 🏠 ⚖
  🏞 🧰 ☀ 🪑 👋 🛋 🧱 📐 🧍 🏚 🤝 🎭 🎲 🛠 ⚜ 🛡 🌾 🎣 🪓 🫐
  🌿 🏰 📚 🎹 🪴 🕰 🚂 💺 🛏 🧳 📦 🏮 🍷 🛰 🖥 🔬 🌱 🛢 🪞 👗
  🏔 🎿 🔥 🌲 🪵 🕯 🗡 🏺 🏜 ⚱ 🗿 🪨 🦣 🍂 🌳 🦴 🤠 🌵 🐎 🏴‍☠
  ⚓ 🗺 💣 🌀 🚜 🌽 🥛 🔨 🌺 🏖 🌴 🏄 🚤 🍹 🍸 🎷 🎰 🗄 🎪 🦁
  🔮 🚢 🛶 🧭 🎬 🎥 🎙 🏛 💎 🚧 🍇 🏥 🦼 💊 🧪 ☢ 🎡 💰 🃏 ❄
  🏎 🎠 🕹 ⚙ 📻 🧊 🛞 ⛽ 🍳 ☕ ⛪ 🔔 🏕 📋 🪐 🚙 🕵 📰 🎆 🍵
  ⛲ ⛏ 🛒 🧨 🚡 🎸 🔊 🥁 🏯 🥷 ✈ 🛍 🍬 🏆 📊 🎃 ⚰ 🪦 🍲 🕸
`.trim().split(/\s+/));

// The file of an icon key.
export const iconFile = key => `art/icons/${Array.from(key, x => x.codePointAt(0).toString(16)).join('-')}.webp`;

// Any emoji, with its variation selector or joined parts.
const EMOJI = /\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
export const iconKey = emoji => emoji.replaceAll('\uFE0F', '');

// Split a text into plain parts and icons: [{ text }, { icon }, ...]. A sign without a picture stays text.
export function splitIcons(text) {
  const out = [];
  let from = 0;
  for (const m of text.matchAll(EMOJI)) {
    const key = iconKey(m[0]);
    if (!ICONS.has(key)) continue;
    if (m.index > from) out.push({ text: text.slice(from, m.index) });
    out.push({ icon: key });
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push({ text: text.slice(from) });
  return out;
}
