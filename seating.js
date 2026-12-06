// ホスト上では編集用のUTF-8 JSONを直接読み込みます。
async function loadWedding() {
  if (location.protocol === "file:") return wedding;
  if (new URLSearchParams(location.search).get("draft") === "1") {
    try {
      const draft = JSON.parse(localStorage.getItem("wedding-seating-draft"));
      if (draft) {
        const banner = document.createElement("p");
        banner.className = "draft-banner";
        banner.textContent = "編集用の下書きプレビュー";
        document.body.prepend(banner);
        return draft;
      }
    } catch (error) {
      console.warn("下書きを読み込めませんでした。", error);
    }
  }
  const response = await fetch("guests.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("ゲスト情報を読み込めませんでした。");
  return response.json();
}

async function renderSeating() {
const wedding = await loadWedding();
const byId = id => document.getElementById(id);
const date = byId("date");
byId("couple").textContent = wedding.couple;
date.dateTime = wedding.date;
const weddingDate = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "full",
  timeZone: "UTC"
});
date.textContent = wedding.date.replaceAll("-", ".");
date.setAttribute("aria-label", weddingDate.format(new Date(wedding.date)));

const dialog = document.querySelector("dialog");
const photos = byId("photos");
const cardTemplate = byId("card");

function makeImage(src, alt) {
  const img = document.createElement("img");
  img.src = src;
  img.alt = alt;
  return img;
}

const parentRelations = new Set(["新郎の父", "新郎の母", "新婦の父", "新婦の母"]);

function introductionGroup(guest) {
  if (guest.seat === "N" && guest.relation === "新婦の父") return 3;
  if (parentRelations.has(guest.relation)) return 2;
  if (/^新[郎婦]の(?:兄|姉|弟|妹|義兄|義姉|義弟|義妹|甥|姪)$/.test(guest.relation)) return 1;
  return 0;
}

function guestDisplayName(guest) {
  const name = guest.name.trim().replace(/様$/, "").trimEnd();
  const omitHonorific = parentRelations.has(guest.relation) || name.replace(/\s/g, "") === "山田真里奈";
  return omitHonorific ? name : `${name} 様`;
}

function showGuest(guest) {
  byId("guest-seat").textContent = `${guest.seat} 卓`;
  byId("guest-name").textContent = guestDisplayName(guest);
  byId("guest-relation").textContent = guest.relation;
  byId("story").textContent = guest.story;
  photos.replaceChildren(...guest.photos.map(photo => makeImage(photo.src, photo.alt)));
  dialog.showModal();
}

function fitSeatLabels(floor) {
  for (const marker of floor.querySelectorAll(".seat-marker")) {
    const label = marker.firstElementChild;
    label.style.fontSize = "";
    const metrics = getComputedStyle(marker);
    const available = marker.clientWidth - parseFloat(metrics.paddingLeft) - parseFloat(metrics.paddingRight);
    const natural = label.getBoundingClientRect().width;
    if (available > 0 && natural > available) {
      label.style.fontSize = `${(available - 1) / natural}em`;
    }
  }
}

const seatLabelObserver = typeof ResizeObserver === "function"
  ? new ResizeObserver(entries => entries.forEach(({target}) => fitSeatLabels(target)))
  : null;

const tables = new Map((wedding.tableRows ?? []).flat().sort().map(seat => [seat, []]));
const tableNav = document.querySelector(".table-nav");
const palette = [
  ["#dce2ff", "#4d5eb7"], ["#f2dbc9", "#955a39"], ["#f6d7ea", "#a44278"],
  ["#d6ecdd", "#2b755b"], ["#ffe0c9", "#a95329"], ["#f9d7d6", "#a84948"],
  ["#e9ddfa", "#704b9c"], ["#f7ecc0", "#7a5d13"], ["#d0edf0", "#246d79"],
  ["#e1e9d4", "#527044"], ["#d7e6fa", "#3c669b"], ["#f4dfd4", "#935743"],
  ["#e8dff2", "#705287"], ["#daebe5", "#326f64"]
];
for (const guest of wedding.guests) {
  if (!tables.has(guest.seat)) tables.set(guest.seat, []);
  tables.get(guest.seat).push(guest);
}

const tableLinks = new Map();
for (const [seat, guests] of tables) {
  const section = document.createElement("section");
  section.className = "group";
  const heading = document.createElement("h3");
  heading.id = `table-${seat}`;
  heading.textContent = `${seat} 卓`;
  const [tint, ink] = palette[tableLinks.size % palette.length];
  section.style.setProperty("--tint", tint);
  section.style.setProperty("--table-ink", ink);

  const link = document.createElement("a");
  link.href = `#${heading.id}`;
  link.textContent = seat;
  link.style.setProperty("--table-ink", ink);
  link.setAttribute("aria-label", heading.textContent);
  tableLinks.set(seat, link);

  const direction = document.createElement("p");
  direction.className = "seat-direction";
  direction.textContent = "高砂側";
  const floor = document.createElement("div");
  floor.className = "seat-diagram";
  floor.setAttribute("role", "group");
  floor.setAttribute("aria-label", `${seat} 卓の座席図`);
  const center = document.createElement("span");
  center.className = "seat-center";
  center.textContent = seat;
  floor.append(center);

  const grid = document.createElement("div");
  grid.className = "grid";
  const mapLink = document.createElement("a");
  mapLink.className = "map-link";
  mapLink.href = "#venue-map";
  mapLink.textContent = "会場の卓配置に戻る";
  section.append(heading, direction, floor, grid, mapLink);
  byId("seats").append(section);

  const positioned = guests.map((guest, index) => ({ guest, position: guest.position ?? index + 1 }));
  positioned.sort((a, b) => a.position - b.position);

  const markers = new Map();
  const introductions = [];
  const equallySpaced = positioned.length >= 4;
  floor.classList.toggle("seat-diagram-even", equallySpaced);

  for (const {guest, position} of positioned) {
    const card = cardTemplate.content.cloneNode(true);
    const article = card.querySelector(".card");
    article.id = `seat-${seat}-${position}`;
    article.tabIndex = -1;
    card.querySelector(".guest-name").textContent = guestDisplayName(guest);
    card.querySelector(".relation").textContent = guest.relation;
    card.querySelector(".description").textContent = guest.introduction.join("\n");
    const icon = card.querySelector(".icon");
    icon.setAttribute("aria-label", `${guestDisplayName(guest)}の写真とエピソードを開く`);
    if (guest.iconImage) {
      icon.append(makeImage(guest.iconImage, ""));
    } else {
      icon.textContent = guest.icon || "✿";
    }
    icon.addEventListener("click", () => showGuest(guest));
    introductions.push({card, group: introductionGroup(guest)});

    const marker = document.createElement("a");
    marker.href = `#${article.id}`;
    const label = document.createElement("span");
    label.textContent = guestDisplayName(guest);
    marker.append(label);
    marker.className = "seat-marker";
    markers.set(position, marker);
  }

  introductions.sort((a, b) => a.group - b.group);
  grid.append(...introductions.map(({card}) => card));

  // The original order around the table runs down the right and up the left.
  const clockwise = [...positioned.filter(({position}) => position > 4),
    ...positioned.filter(({position}) => position <= 4).reverse()];
  for (const [index, {position}] of clockwise.entries()) {
    const marker = markers.get(position);
    if (equallySpaced) {
      // Keep the bride’s parents level with each other on table N.
      const phase = seat === "N" ? 0 : 0.5;
      const angle = (index + phase) * 2 * Math.PI / clockwise.length;
      marker.style.left = `${50 + 36.5 * Math.sin(angle)}%`;
      marker.style.top = `${50 - 36.5 * Math.cos(angle)}%`;
    } else {
      const row = (position - 1) % 4;
      const side = position <= 4 ? -1 : 1;
      const offset = [21, 33, 33, 21][row];
      marker.style.left = `${50 + side * offset}%`;
      marker.style.top = `${[10, 37, 63, 90][row]}%`;
    }
    floor.append(marker);
  }
  seatLabelObserver?.observe(floor);
}

document.fonts?.ready.then(() => {
  document.querySelectorAll(".seat-diagram").forEach(fitSeatLabels);
});

function appendVenueRow(seats) {
  const row = document.createElement("div");
  row.className = "venue-row";
  for (const seat of seats) {
    const link = tableLinks.get(seat);
    if (link) {
      row.append(link);
      tableLinks.delete(seat);
    }
  }
  if (row.childElementCount) tableNav.append(row);
}

for (const row of wedding.tableRows ?? []) appendVenueRow(row);
const remainingSeats = [...tableLinks.keys()];
for (let start = 0; start < remainingSeats.length; start += 4) {
  appendVenueRow(remainingSeats.slice(start, start + 4));
}

}
renderSeating().catch(error => {
  console.error(error);
  document.getElementById("seats").textContent = "ゲスト情報を読み込めませんでした。guests.json の内容をご確認ください。";
});
