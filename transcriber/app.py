"""Локальная расшифровка. Веса модели скачиваются при первом запуске и в архив не входят."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

MODEL = "large-v3-turbo"
REPO = "mobiuslabsgmbh/faster-whisper-large-v3-turbo"


def _stamp(seconds: float, comma: str = ",") -> str:
    ms = int(round(max(seconds, 0) * 1000))
    hours, ms = divmod(ms, 3_600_000)
    minutes, ms = divmod(ms, 60_000)
    sec, ms = divmod(ms, 1000)
    return f"{hours:02d}:{minutes:02d}:{sec:02d}{comma}{ms:03d}"


def write_outputs(folder: Path, segments: list[dict]) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    text = "\n".join(row["text"] for row in segments)
    (folder / "result.txt").write_text(text + ("\n" if text else ""), encoding="utf-8")
    srt = []
    for index, row in enumerate(segments, 1):
        srt.append(f"{index}\n{_stamp(row['start'])} --> {_stamp(row['end'])}\n{row['text']}\n")
    body = "\n".join(srt)
    (folder / "result.srt").write_text(body, encoding="utf-8")
    vtt = "WEBVTT\n\n" + body.replace(",", ".")
    (folder / "result.vtt").write_text(vtt, encoding="utf-8")
    (folder / "result.json").write_text(json.dumps({"segments": segments}, ensure_ascii=False, indent=2), encoding="utf-8")


def check() -> str:
    import faster_whisper
    return str(getattr(faster_whisper, "__version__", "installed"))


def _av_compat() -> None:
    import av
    import faster_whisper.audio as audio
    if getattr(av.open, "_olivia_compat", False):
        return
    original = av.open

    def open_compat(*args, **kwargs):
        kwargs.pop("metadata_errors", None)
        return original(*args, **kwargs)

    open_compat._olivia_compat = True
    av.open = open_compat
    audio.av.open = open_compat


def transcribe(source: Path, folder: Path, model: str, language: str | None, device: str, cache: Path | None) -> int:
    _av_compat()
    from faster_whisper import WhisperModel
    chosen = language if language and language != "auto" else None
    loaded = WhisperModel(model, device=device, compute_type="int8", download_root=str(cache) if cache else None)
    rows = []
    segments, _info = loaded.transcribe(str(source), language=chosen, vad_filter=True)
    for index, segment in enumerate(segments, 1):
        rows.append({"start": segment.start, "end": segment.end, "text": segment.text.strip()})
        print(f"{index} {_stamp(segment.start)} {segment.text.strip()}", flush=True)
    write_outputs(folder, rows)
    return len(rows)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Olivia Transcriber. Модель скачивается отдельно при первом запуске, около 1,6 ГБ.")
    parser.add_argument("source", nargs="*", type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--model", default=MODEL)
    parser.add_argument("--model-dir", type=Path)
    parser.add_argument("--language", default="auto")
    parser.add_argument("--device", default="cpu")
    parser.add_argument("--cache", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args(argv)
    if args.check:
        print(check())
        print(REPO)
        print("модель при первом запуске, около 1,6 ГБ, лицензия MIT")
        print("проверено: Linux, Python 3.12, CPU. Windows не проверялась.")
        return 0
    files = [path for path in args.source if path.is_file()]
    if not files:
        print("нужен хотя бы один существующий аудио- или видеофайл", file=sys.stderr)
        return 2
    model = str(args.model_dir) if args.model_dir else args.model
    failures = 0
    for path in files:
        folder = args.out if len(files) == 1 and args.out else path.with_suffix("")
        try:
            count = transcribe(path, folder, model, args.language, args.device, args.cache)
        except Exception as exc:
            print(f"{path.name}: {exc}", file=sys.stderr)
            failures += 1
            continue
        print(f"{path.name}: сегментов {count}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
