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
3. Set `sample: false` and `lock_by_date: true`.

## Date-locking

With `lock_by_date: true`, each window opens at 00:00 on its day, by the clock of the device viewing the page. To preview, open the page with `?reset` at the end of the address to close every window again.

## Not done yet

- **The lock is basic.** All content is still in the page source, and changing the phone's date unlocks windows. A stronger version would encrypt each day's content (AES-GCM) and use a daily GitHub Action to publish that day's key.
- Music falls back to a built-in jingle; set `music:` to your song file. On iPhone, the ringer switch must be on for the built-in jingle to be heard.
