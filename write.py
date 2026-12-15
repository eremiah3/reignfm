from pathlib import Path
import shutil


ROOT = Path(__file__).resolve().parent
EXAMPLE_ENV = ROOT / ".env.example"
LOCAL_ENV = ROOT / ".env"


def main() -> None:
    if LOCAL_ENV.exists():
        print("Local .env already exists; leaving it unchanged.")
        return
    if not EXAMPLE_ENV.is_file():
        raise FileNotFoundError(f"Environment template not found: {EXAMPLE_ENV}")

    shutil.copyfile(EXAMPLE_ENV, LOCAL_ENV)
    print("Created .env from .env.example. Replace placeholder values before running the app.")


if __name__ == "__main__":
    main()
