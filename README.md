# QR.

A small, single-file QR code generator and scanner that runs entirely in your
browser. No ads, no telemetry, no network calls, no build step to use it.

## Why this exists

Search the web for "QR code generator" and you'll find dozens of tools that
share the same handful of problems:

1. **Pages stuffed with advertising.** What should take three seconds takes
   thirty, plus a cookie banner.
2. **Your data is sent to a server.** That Wi-Fi password you just
   "generated" is now sitting in someone's access log.
3. **They're closed source.** You have no way to verify what's happening with
   the data you type in.
4. **They look like they were assembled by accident.** Cluttered, generic,
   covered in modal dialogs.

This is a counter-proposal: one HTML file, ~340&nbsp;KB, that does the job
and gets out of the way.

## Using it

1. Download `index.html`.
2. Open it. (Double-click, or `xdg-open index.html`, or drag it into a browser.)
3. That's it. The page works from `file://` and never makes a network request.

If you'd rather host it, drop the file on any static server (nginx, Caddy,
GitHub Pages, an S3 bucket, a USB stick, etc.). The Content-Security-Policy
in the document blocks all outbound `connect-src`, so even an accidental
`fetch()` will fail loudly.

## What it does

**Generate** QR codes from:

- URLs (with `https://` prepended automatically when missing)
- Plain text
- Wi-Fi credentials (WPA / WPA2 / WPA3 / WEP / open, hidden flag)
- vCard 3.0 contacts
- Email (`mailto:` with subject and body)
- SMS (`SMSTO:` with prefilled message)
- Telephone numbers
- Geographic coordinates (`geo:` URI with optional label)
- Calendar events (iCalendar VEVENT)
- A raw mode that passes whatever you type straight through

**Customise** error correction (L / M / Q / H), pixel size, quiet-zone
margin, foreground & background colours, and an optional logo overlay (which
automatically forces error correction to H so the code remains scannable).

**Export** as SVG (vector), PNG (raster), copy the encoded payload to the
clipboard, or print &mdash; the print stylesheet hides the chrome and
centres the code on the page with the payload underneath.

**Scan** existing codes via your webcam. The video stream stays in the tab;
no frames go anywhere. Decoded results can be copied, opened (when they're
URLs), or loaded straight back into the generator.

**History** of the last 25 codes you generated lives in your browser's
localStorage. Wi-Fi passwords are explicitly stripped before saving.

## Keyboard shortcuts

Press <kbd>?</kbd> in the page for the list. Briefly: <kbd>g</kbd>,
<kbd>s</kbd>, <kbd>h</kbd> jump between sections; <kbd>1</kbd>&hellip;<kbd>0</kbd>
switch payload type.

## Building from source

The repository ships with `index.html` already built. If you want to rebuild
it after editing the template or app code:

```sh
./build.sh
```

That's a 12-line shell script that runs Python to splice
`src/index.template.html`, `vendor/qrcode.min.js`, `vendor/jsQR.js`, and
`src/app.js` into one file. There is no toolchain.

The repository layout:

```
index.html                  -- the deliverable
build.sh                    -- rebuild script
src/
  index.template.html       -- HTML, CSS, markup
  app.js                    -- application logic
vendor/
  qrcode.js                 -- Kazuhiko Arase, MIT (unminified, for reference)
  qrcode.min.js             -- the version baked into index.html
  jsQR.js                   -- Cosmo Wolfe, Apache 2.0
  jsqr.LICENSE              -- full Apache 2.0 text
```

## Privacy guarantees, written down

- The page makes zero outbound HTTP requests at runtime. The CSP meta tag in
  the document explicitly denies `connect-src`.
- No analytics. No remote fonts. No third-party scripts. No cookies.
- The webcam is only requested when you click "Start camera" on the Scan
  tab, never on page load. Stopping the camera releases the device handle.
- localStorage is used only for: your colour theme preference, and the
  history of generated codes (without Wi-Fi passwords). Clearing site data
  in your browser removes both.

If you find a way these claims are not true, please open an issue. They are
the point of the project.

## Contributing

Bug reports and small fixes are welcome. Two requests:

- Keep the no-build, no-dependency posture. Anything that requires npm to
  use the file as a user is out of scope.
- Match the existing aesthetic. Restraint over decoration.

## Credits

Built on the shoulders of two excellent libraries:

- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by
  Kazuhiko Arase &mdash; MIT
- [jsQR](https://github.com/cozmo/jsQR) by Cosmo Wolfe &mdash; Apache 2.0

## Licence

MIT. See [LICENSE](./LICENSE).
