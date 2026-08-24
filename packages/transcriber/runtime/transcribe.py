import argparse
import json
import sys


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("audio", nargs="?")
    parser.add_argument("--model", default="small")
    parser.add_argument("--language")
    parser.add_argument("--device", default="auto")
    parser.add_argument("--compute-type", default="default")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        from faster_whisper import WhisperModel
    except Exception:
        print("faster-whisper is not installed", file=sys.stderr)
        return 2
    if args.check:
        print(json.dumps({"ok": True}))
        return 0
    if not args.audio:
        return 2
    model = WhisperModel(args.model, device=args.device, compute_type=args.compute_type)
    segments, info = model.transcribe(args.audio, language=args.language, vad_filter=True, beam_size=5)
    payload = {
        "language": info.language,
        "segments": [
            {"start": segment.start, "end": segment.end, "text": segment.text.strip()}
            for segment in segments if segment.text.strip()
        ],
    }
    print(json.dumps(payload, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
