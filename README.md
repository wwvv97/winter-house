# Winter House

An advent calendar for December, from the 1st to the 26th: a gingerbread house whose windows open onto messages, photos, videos, vouchers and mini-games. Python builds it into a static site for GitHub Pages; the site is designed for the iPhone first.

## Build

```sh
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python build.py                          # sample content
.venv\Scripts\python build.py --config calendar.yaml   # real content
```

The output goes to `site/`.

## Preview on an iPhone

```sh
.venv\Scripts\python -m http.server 8000 -d site --bind 0.0.0.0
```

Open `http://<this PC's IP>:8000` in Safari on an iPhone on the same Wi-Fi. Run `ipconfig` and use the IPv4 address. Windows may ask to let Python through the firewall; allow it on private networks.

To install it like an app: tap Share, then **Add to Home Screen**.

## Real content

1. Copy `sample_calendar.yaml` to `calendar.yaml` and put photos in `media/`. Both are git-ignored, so the raw content never reaches the public repo.
2. The comment block at the top of the YAML lists every door type and its fields.
3. Set `sample: false`. **Before she sees it, turn on date-locking** (see below).

## Not done yet

- **Date-locking is OFF** (`lock_by_date: false`). The final version will encrypt each day's content (AES-GCM) and use a daily GitHub Action to publish that day's key, so no window can be peeked at early, not even in the page source.
- Music falls back to a built-in jingle; set `music:` to your song file. On iPhone, the ringer switch must be on for the built-in jingle to be heard.
