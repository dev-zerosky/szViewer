# szViewer

[한국어](README.md) · [English](README.en.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

## Installation and updates

Run the [Windows x64 installer](https://github.com/dev-zerosky/szViewer/releases/latest/download/szViewerSetup.exe). Velopack installations check GitHub for stable releases on startup and every four hours. Downloaded updates take effect on the next launch. Development and unpacked builds do not auto-update.

An Electron image viewer for Windows. The image list and keyboard shortcuts are inspired by [szPlayer](https://github.com/dev-zerosky/szPlayer).

## Getting started

Double-click `start.cmd` if dependencies are installed. For a fresh checkout, install Node.js 22.12+ and npm, then run `npm ci` followed by `npm start`.

Drop images, a folder, or a ZIP or CBZ archive into the window. Supported formats are JPG, JPEG, PNG, GIF, WebP, BMP, AVIF, ICO, SVG, APNG, TIFF, TIF, PSD, TGA, DDS, ASE and ASEPRITE. Folders are scanned one level only. Archives can be up to 512 MB, with each image under 100 MB.

TIFF displays the first image. PSD uses the saved composite without layer editing. TIFF and PSD previews support up to 50 megapixels.

## Textures and channels

TGA supports true color, grayscale, palettes and RLE. DDS supports common uncompressed RGB and RGBA layouts, BC1–BC5 and BC7. The viewer shows the top mip of the first face. BC6H is unsupported. Both formats have a 50-megapixel preview limit.

Choose a channel from the context menu under **View → Color channels** or press **C** to cycle. **RGBA** shows the original and **RGB** ignores alpha. **R / G / B / A** show individual values in grayscale. In A, black is transparent and white is opaque. **Ctrl+C** copies the selected image’s current channel and frame.

## Reading settings

Use the book button or **Ctrl+M**. Single-page view, adjacent image preloading and reading history are enabled by default.

- In **Two pages**, navigate by pairs. Click or tap a page to select it. A purple line marks the active page.
- In **Continuous**, scroll vertically with the wheel or a finger. Zoom with **Ctrl+wheel** or a pinch.
- In single and two-page views, you can keep zoom and position or choose fade and slide transitions.
- Reopening a folder, ZIP or CBZ restores the last image. Opening a specific file takes priority. Turning off position memory clears the saved history.

## Touch gestures

Swipe left for the next image or right for the previous one. Pinch to zoom. When zoomed in, drag with one finger to pan. Double-tap to zoom in and double-tap again to fit the image to the window.

## Animation

Multi-frame GIF, WebP and APNG files (including animated .png files) share the Aseprite playback controls. Drag the timeline to pause and inspect a frame and its duration in milliseconds.

**Space** plays or pauses, **[ / ]** steps through frames, and **Shift+Space** toggles the file slideshow. Aseprite files play with visible layers composited at the original frame durations.

Use **P** for pixel smoothing, **B** for the transparency grid and **3 / 4 / 5 / 6** for 2×, 4×, 8× and 16× zoom. Tilemaps are skipped and some special blend modes use normal blending.

## Language

**Right-click → Language** and choose Korean, English, Japanese or Simplified Chinese. The interface changes immediately, keeps your current image open and remembers your choice. On first launch, szViewer uses the first preferred Windows language. All Chinese variants use Simplified Chinese. Other unsupported languages fall back to English.

## Controls

- **Ctrl+O** opens images. **Ctrl+W** closes all. **F1** shows shortcuts.
- **Ctrl+P** toggles the list, where you can enable automatic inclusion of images from the same folder. **Delete** removes an entry from the list only.
- **← / →** or **PgUp / PgDn** moves between images.
- Scroll to zoom and drag to pan. **1 / 2 / 3** sets 50%, 100% or 200%. **F** fits the image to the window. **R** rotates 90° clockwise.
- **Space** starts or pauses a slideshow with a three-second interval. **Enter** or a double-click toggles full screen.

- **Home / End** jumps to the first or last image. **T** toggles always on top.
- **Shift+R** rotates left. **H / V** flips horizontally or vertically. **Ctrl+C** copies the full image with these changes, leaving the original intact.
- **I** shows dimensions, file size and available EXIF data. **Ctrl+E** reveals the image or its archive in Explorer.
- **Delete** removes a list entry. **Ctrl+Delete** moves the original to the Recycle Bin after confirmation. Images inside archives cannot be deleted.

## Windows file associations

At startup, szViewer registers for the 15 image extensions above for the current user. ZIP and CBZ associations are unchanged. Press **Ctrl+Shift+D** to open Windows default apps. Find szViewer and select it for each extension you want. Choosing **Later** in the prompt suppresses reminders until the next launch.

Double-clicking an associated image in Explorer opens it in the existing window. Development settings are stored in `.runtime/profile`. If you move the project, run `start.cmd` from the new location to update the registered Electron path.

This app was developed with the help of AI.
