// frontend/script.js
const SERVER = "https://ytd-opdc.onrender.com"; // REPLACE with your backend
git push --set-upstream origin main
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

fetchBtn.addEventListener("click", fetchInfo);
downloadBtn.addEventListener("click", startDownload);

async function fetchInfo() {
    const url = linkInput.value.trim();
    resetStatus();
    if (!url) {
        setStatus("Please paste a YouTube link.", true);
        return;
    }
    setStatus("Fetching info...");
    try {
        const res = await fetch(`${SERVER}/info`, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({ url })
        });
        const data = await res.json();
        if (!res.ok) {
            setStatus("Error: " + (data.error || "Unable to fetch info"), true);
            return;
        }
        // populate preview
        preview.classList.remove("hidden");
        thumb.src = data.thumbnail || "";
        titleEl.innerText = data.title || "Unknown title";
        uploaderEl.innerText = data.uploader ? `by ${data.uploader}` : "";
        // populate formats
        formatSelect.innerHTML = "";
        if (data.formats && data.formats.length>0) {
            data.formats.forEach(f => {
                const label = `${f.label} ${f.ext ? "(" + f.ext + ")" : ""}`;
                const opt = document.createElement("option");
                opt.value = f.format_id || "";
                opt.dataset.ext = f.ext || "";
                opt.innerText = label;
                formatSelect.appendChild(opt);
            });
        } else {
            const opt = document.createElement("option");
            opt.value = "";
            opt.innerText = "best available";
            formatSelect.appendChild(opt);
        }
        setStatus("Preview ready. Choose resolution or select MP3.");
    } catch (err) {
        setStatus("Error fetching info: " + err.message, true);
    }
}

async function startDownload() {
    const url = linkInput.value.trim();
    const type = typeSelect.value; // audio or video
    const format_id = formatSelect.value || null;
    resetStatus();
    if (!url) {
        setStatus("Please paste a YouTube link.", true);
        return;
    }
    setStatus("Preparing download...");
    try {
        const res = await fetch(`${SERVER}/download`, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({ url, type, format_id })
        });
        // If server returns a JSON error body
        const ct = res.headers.get("content-type") || "";
        if (!res.ok) {
            let errText = "Download failed.";
            if (ct.includes("application/json")) {
                const j = await res.json();
                errText = j.error || errText;
            } else {
                errText = await res.text();
            }
            setStatus("Error: " + errText, true);
            return;
        }

        // stream file blob and prompt download
        const blob = await res.blob();
        // determine ext
        let ext = "mp4";
        if (type === "audio") ext = "mp3";
        // fallback name from header
        let filename = "download." + ext;
        const disp = res.headers.get("content-disposition");
        if (disp) {
            const m = /filename="?(.+)"?/.exec(disp);
            if (m && m[1]) filename = m[1];
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setStatus("Download complete.");
    } catch (err) {
        setStatus("Download error: " + err.message, true);
    }
}

function setStatus(msg, isError=false) {
    statusEl.innerText = msg;
    statusEl.style.color = isError ? "#ff6b6b" : "#a7f3d0";
}

function resetStatus() {
    statusEl.innerText = "";
    statusEl.style.color = "";
}
