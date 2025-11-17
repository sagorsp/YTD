// ----------------------------
// YouTube Downloader Script
// ----------------------------
const SERVER = "https://ytd-kay6.onrender.com"; // Deployed backend

// Elements
const fetchBtn = document.getElementById("fetchBtn");
const downloadBtn = document.getElementById("downloadBtn");
const linkInput = document.getElementById("link");
const preview = document.getElementById("preview");
const thumb = document.getElementById("thumb");
const titleEl = document.getElementById("title");
const uploaderEl = document.getElementById("uploader");
const statusEl = document.getElementById("status");
const formatSelect = document.getElementById("formatSelect");
const typeSelect = document.getElementById("typeSelect");

// Event Listeners
fetchBtn.addEventListener("click", fetchInfo);
downloadBtn.addEventListener("click", startDownload);

// ----------------------------
// Fetch video info from backend
// ----------------------------
async function fetchInfo() {
  const url = linkInput.value.trim();
  resetStatus();
  if (!url) {
    setStatus("Please paste a YouTube link.", true);
    return;
  }

  setStatus("Fetching video info...");

  try {
    const res = await fetch(`${SERVER}/info`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url })
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Failed to fetch video info");
    }

    // Show preview
    preview.classList.remove("hidden");
    thumb.src = data.thumbnail || "";
    titleEl.innerText = data.title || "Unknown";
    uploaderEl.innerText = data.uploader ? `by ${data.uploader}` : "";

    // Populate formats
    formatSelect.innerHTML = "";
    data.formats.forEach(f => {
      let opt = document.createElement("option");
      opt.value = f.format_id;
      opt.innerText = f.label + (f.ext ? ` (${f.ext})` : "");
      formatSelect.appendChild(opt);
    });

    setStatus("Video info loaded! Choose resolution or audio type.");
  } catch (err) {
    console.error(err);
    setStatus("Error: " + err.message, true);
  }
}

// ----------------------------
// Download video/audio
// ----------------------------
async function startDownload() {
  const url = linkInput.value.trim();
  const type = typeSelect.value;
  const format_id = formatSelect.value;

  resetStatus();
  setStatus("Preparing download...");

  try {
    const res = await fetch(`${SERVER}/download`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, type, format_id })
    });

    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || "Download failed");
    }

    const blob = await res.blob();
    let ext = type === "audio" ? "mp3" : "mp4";
    let filename = `download.${ext}`;

    // Try get filename from headers
    const disp = res.headers.get("content-disposition");
    if (disp) {
      const match = /filename="?(.+)"?/.exec(disp);
      if (match && match[1]) filename = match[1];
    }

    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();

    setStatus("Download completed!");
  } catch (err) {
    console.error(err);
    setStatus("Error: " + err.message, true);
  }
}

// ----------------------------
// Helpers
// ----------------------------
function setStatus(msg, isError = false) {
  statusEl.innerText = msg;
  statusEl.style.color = isError ? "#ff6b6b" : "#a7f3d0";
}

function resetStatus() {
  statusEl.innerText = "";
}
