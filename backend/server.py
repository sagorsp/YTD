# backend/server.py
from flask import Flask, request, jsonify, send_file, after_this_request
import yt_dlp
import time
import os
import re
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

app = Flask(__name__)
TMP_DIR = "tmp_downloads"
os.makedirs(TMP_DIR, exist_ok=True)

def safe_filename(s):
    # remove invalid chars
    return re.sub(r'[^A-Za-z0-9_\-\. ]+', '', s).strip()

@app.route("/info", methods=["POST"])
def info():
    """Return metadata and available formats for a given YouTube URL."""
    try:
        data = request.get_json()
        url = data.get("url")
        if not url:
            return jsonify({"error": "No URL provided"}), 400

        ydl_opts = {"quiet": True, "skip_download": True}
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)

        # choose video formats that have both video+audio or video-only (we will show combined options)
        formats = []
        for f in info.get("formats", []):
            # include only mp4/webm formats and avoid DASH video-only entries that are hard to merge on client
            # but we will present formats with 'format_id' to yt-dlp to download bestvideo+bestaudio when needed
            fmt = {
                "format_id": f.get("format_id"),
                "ext": f.get("ext"),
                "format_note": f.get("format_note"),
                "resolution": f.get("resolution") or f.get("height"),
                "fps": f.get("fps"),
                "filesize": f.get("filesize") or f.get("filesize_approx"),
                "tbr": f.get("tbr"),
                "acodec": f.get("acodec"),
                "vcodec": f.get("vcodec"),
            }
            formats.append(fmt)

        # compress formats to unique resolution choices (prefer mp4) for UI clarity
        choices = {}
        for f in formats:
            res = f.get("resolution") or (str(f.get("tbr")) + "kbps")
            if res is None:
                res = f.get("format_note") or "unknown"
            key = str(res)
            # pick a representative format (prefer mp4)
            chosen = choices.get(key)
            if not chosen or (f.get("ext") == "mp4" and chosen.get("ext") != "mp4"):
                choices[key] = f

        format_list = []
        for k, f in sorted(choices.items(), key=lambda x: (x[0] if x[0] != "unknown" else "zz")):
            format_list.append({
                "label": k,
                "format_id": f["format_id"],
                "ext": f["ext"],
                "filesize": f["filesize"],
                "vcodec": f["vcodec"],
                "acodec": f["acodec"]
            })

        result = {
            "id": info.get("id"),
            "title": info.get("title"),
            "uploader": info.get("uploader"),
            "duration": info.get("duration"),
            "thumbnail": info.get("thumbnail"),
            "formats": format_list
        }
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/download", methods=["POST"])
def download():
    """
    Download endpoint.
    Accepts JSON:
    { "url": "...", "type": "video"|"audio", "format_id": "<optional format id>" }
    """
    try:
        data = request.get_json()
        url = data.get("url")
        dl_type = data.get("type", "video")  # "video" or "audio"
        format_id = data.get("format_id")  # optional

        if not url:
            return jsonify({"error": "No URL provided"}), 400

        # generate filename
        ts = str(int(time.time()))
        # probe for title to produce friendly filename
        probe_opts = {"quiet": True, "skip_download": True}
        with yt_dlp.YoutubeDL(probe_opts) as ydl:
            info = ydl.extract_info(url, download=False)

        title = safe_filename(info.get("title", "video"))
        if dl_type == "audio":
            out_name = f"{title}_{ts}.mp3"
            out_path = os.path.join(TMP_DIR, out_name)
            ydl_opts = {
                "outtmpl": os.path.join(TMP_DIR, f"{title}_{ts}.%(ext)s"),
                "format": "bestaudio/best",
                "postprocessors": [{
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "mp3",
                    "preferredquality": "192",
                }],
                "quiet": True,
                "noplaylist": True
            }
        else:
            # video download
            out_name = f"{title}_{ts}.mp4"
            out_path = os.path.join(TMP_DIR, out_name)
            # If specific format_id provided, use it as format; otherwise use bestvideo+bestaudio merge
            if format_id:
                format_spec = format_id
            else:
                format_spec = "bestvideo+bestaudio/best"

            ydl_opts = {
                "outtmpl": os.path.join(TMP_DIR, f"{title}_{ts}.%(ext)s"),
                "format": format_spec,
                "merge_output_format": "mp4",
                "quiet": True,
                "noplaylist": True
            }

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])

        # locate downloaded file (mp4 or mp3)
        # pick the first file that starts with title_ts
        pattern = f"{title}_{ts}"
        files = [f for f in os.listdir(TMP_DIR) if f.startswith(pattern)]
        if not files:
            return jsonify({"error": "Download failed or file not found"}), 500

        filepath = os.path.join(TMP_DIR, files[0])

        @after_this_request
        def remove_file(response):
            try:
                os.remove(filepath)
            except Exception as ex:
                app.logger.error("Error removing file: %s", ex)
            return response

        # send file as attachment
        return send_file(filepath, as_attachment=True)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 10000))
    app.run(host="0.0.0.0", port=port)

