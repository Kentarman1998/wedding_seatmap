const draftKey = "wedding-seating-draft";
const byId = id => document.getElementById(id);
const layoutForm = byId("layout-form");
const layoutRows = byId("layout-rows");
const tableSelect = byId("editor-table");
const seatGrid = byId("editor-seats");
const guestForm = byId("guest-form");
const destinationTable = byId("edit-table");
const destinationPosition = byId("edit-position");
const status = byId("editor-status");

let data;
let tableNames;
let selectedPosition;

function message(text, error = false) {
  status.textContent = text;
  status.toggleAttribute("data-error", error);
}

function save(next) {
  try {
    localStorage.setItem(draftKey, JSON.stringify(next));
    data = next;
    message("下書きを保存しました。");
    return true;
  } catch {
    message("下書きを保存できませんでした。", true);
    return false;
  }
}

function guestAt(table, position) {
  return data.guests.find(guest => guest.seat === table && guest.position === position);
}

function positionLabel(position) {
  return `${position <= 4 ? "左" : "右"}側・上から${(position - 1) % 4 + 1}つ目`;
}

function renderLayout() {
  layoutRows.replaceChildren();
  // An extra blank row lets the editor add a row without changing the data format.
  [...data.tableRows, []].forEach((row, index) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    label.textContent = `高砂側から ${index + 1} 段目`;
    input.value = row.join(" ");
    input.autocomplete = "off";
    label.append(input);
    layoutRows.append(label);
  });
}

function renderSeats() {
  seatGrid.replaceChildren();
  for (let position = 1; position <= 8; position++) {
    const guest = guestAt(tableSelect.value, position);
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = guest?.name ?? "ゲストを追加";
    button.setAttribute("aria-label", `${positionLabel(position)} ${button.textContent}`);
    button.setAttribute("aria-pressed", String(position === selectedPosition));
    button.toggleAttribute("data-empty", !guest);
    button.addEventListener("click", () => selectSeat(position));
    seatGrid.append(button);
  }
}

function showDestination() {
  const target = guestAt(destinationTable.value, Number(destinationPosition.value));
  const current = guestAt(tableSelect.value, selectedPosition);
  byId("move-note").textContent = target && target !== current
    ? (current ? `${target.name}さんと座席を入れ替えます。` : "この位置にはゲストがいます。空いている位置を選んでください。")
    : "";
}

function selectSeat(position) {
  selectedPosition = position;
  renderSeats();
  const guest = guestAt(tableSelect.value, position);
  byId("selected-seat").textContent = `${tableSelect.value} 卓 · ${positionLabel(position)}`;
  byId("edit-name").value = guest?.name ?? "";
  byId("edit-relation").value = guest?.relation ?? "";
  byId("edit-intro").value = guest?.introduction.join("\n") ?? "";
  byId("edit-story").value = guest?.story ?? "";
  byId("remove-guest").hidden = !guest;
  destinationTable.value = tableSelect.value;
  destinationPosition.value = String(position);
  guestForm.hidden = false;
  showDestination();
}

function loadEditor() {
  renderLayout();
  tableSelect.replaceChildren();
  destinationTable.replaceChildren();
  for (const table of tableNames) {
    tableSelect.add(new Option(`${table} 卓`, table));
    destinationTable.add(new Option(`${table} 卓`, table));
  }
  destinationPosition.replaceChildren();
  for (let position = 1; position <= 8; position++) {
    destinationPosition.add(new Option(positionLabel(position), position));
  }
  selectedPosition = undefined;
  guestForm.hidden = true;
  renderSeats();
}

function validLayout(rows) {
  if (!Array.isArray(rows) || !rows.every(row => Array.isArray(row) && row.length >= 1 && row.length <= 4)) return false;
  const flat = rows.flat();
  return flat.length === tableNames.length && new Set(flat).size === flat.length && flat.every(name => tableNames.includes(name));
}

function validData(value) {
  if (!value || typeof value.couple !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.date)
      || !validLayout(value.tableRows) || !Array.isArray(value.guests)) return false;
  const occupied = new Set();
  return value.guests.every(guest => {
    if (!guest || !tableNames.includes(guest.seat) || !Number.isInteger(guest.position) || guest.position < 1 || guest.position > 8
        || !["name", "relation", "icon", "iconImage", "story"].every(key => typeof guest[key] === "string")
        || !guest.name.trim() || !Array.isArray(guest.introduction) || !guest.introduction.every(line => typeof line === "string")
        || !Array.isArray(guest.photos) || !guest.photos.every(photo => photo && typeof photo.src === "string" && typeof photo.alt === "string")) return false;
    const key = `${guest.seat}-${guest.position}`;
    if (occupied.has(key)) return false;
    occupied.add(key);
    return true;
  });
}

layoutForm.addEventListener("submit", event => {
  event.preventDefault();
  const rows = [...layoutRows.querySelectorAll("input")]
    .map(input => input.value.trim().toUpperCase().split(/[\s,、]+/).filter(Boolean)).filter(row => row.length);
  if (!validLayout(rows)) {
    message("各卓を1回ずつ、1段に4卓まで入力してください。", true);
    return;
  }
  if (save({...data, tableRows: rows})) renderLayout();
});

tableSelect.addEventListener("change", () => {
  selectedPosition = undefined;
  guestForm.hidden = true;
  renderSeats();
});
destinationTable.addEventListener("change", showDestination);
destinationPosition.addEventListener("change", showDestination);

guestForm.addEventListener("submit", event => {
  event.preventDefault();
  const name = byId("edit-name").value.trim();
  if (!name) {
    message("氏名を入力してください。", true);
    return;
  }
  const original = guestAt(tableSelect.value, selectedPosition);
  const seat = destinationTable.value;
  const position = Number(destinationPosition.value);
  const target = guestAt(seat, position);
  if (!original && target) {
    message("ゲストがいない位置を選んでください。", true);
    return;
  }
  const guest = {
    ...(original ?? {icon: "", iconImage: "", photos: []}),
    name,
    relation: byId("edit-relation").value.trim(),
    introduction: byId("edit-intro").value.split("\n").map(line => line.trim()).filter(Boolean),
    story: byId("edit-story").value.trim(),
    seat,
    position
  };
  const guests = data.guests.map(item => {
    if (item === original) return guest;
    if (item === target) return {...target, seat: original.seat, position: original.position};
    return item;
  });
  if (!original) guests.push(guest);
  if (save({...data, guests})) {
    tableSelect.value = seat;
    selectSeat(position);
  }
});

byId("remove-guest").addEventListener("click", () => {
  const guest = guestAt(tableSelect.value, selectedPosition);
  if (guest && confirm(`${guest.name}さんを下書きから削除しますか？`)
      && save({...data, guests: data.guests.filter(item => item !== guest)})) selectSeat(selectedPosition);
});

byId("export").addEventListener("click", () => {
  if (!data) return;
  const file = new Blob([JSON.stringify(data, null, 2) + "\n"], {type: "application/json"});
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "guests.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

byId("import-button").addEventListener("click", () => byId("import").click());

byId("import").addEventListener("change", async event => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file || !tableNames) return;
  try {
    const imported = JSON.parse((await file.text()).replace(/^\uFEFF/, ""));
    if (!validData(imported)) throw new Error();
    if (confirm("読み込んだファイルで現在の下書きを置き換えますか？") && save(imported)) loadEditor();
  } catch {
    message("席次表のデータを読み込めませんでした。ファイルの形式をご確認ください。", true);
  }
});

try {
  const response = await fetch("guests.json", {cache: "no-cache"});
  if (!response.ok) throw new Error();
  data = await response.json();
  tableNames = [...new Set(data.tableRows.flat())].sort();
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey));
    if (saved && validData(saved)) {
      data = saved;
      message("保存済みの下書きを開きました。");
    }
  } catch {
    message("保存済みの下書きを開けなかったため、サイトのデータを表示します。", true);
  }
  loadEditor();
  byId("editor-fields").disabled = false;
} catch {
  message("席次表のデータを読み込めませんでした。", true);
}
