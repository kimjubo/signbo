# SignBo

Take a photo of a building, see a real 3D sign on it at real size, and get the files a sign shop needs.

**Try it: https://kimjubo.github.io/signbo/** (free, no sign-up, works on phones and computers)

![1. Snap your storefront. 2. See your sign on it. 3. Send the files to a sign shop. 4. They build it and put it up.](docs/how-it-works.png)

## What it does

- Finds the wall in your photo and suggests a sign size and position. You can type the real storefront width to correct the scale.
- 12 sign types: channel letters, trimless, reverse channel (halo), open-face neon, marquee, flat cut-out, LED neon, lightbox, push-through, panel, blade and awning.
- 62 free fonts for English signs, 10 for Korean, all thick enough to build as channel letters, and 37 symbols. Or upload your own logo as SVG, PNG or JPG.
- Minimum stroke and letter height for each sign type, from published fabricator guides. Sizes that cannot be built are raised or blocked.
- Day and night views, photo and 3D views, millimetres and feet.
- Shop files: PDF drawing, DXF, SVG, GLB, a spec sheet (CSV) and a preview image.
- Your photos stay on your device. There is no server.

SignBo does not contact a sign shop for you. You download the files and send them yourself.

Sizes come from a photo, so they are estimates. **Measure on site before anything is built, and check your local sign code.** SignBo does not check local rules.

## Run it yourself

```
node test/serve.mjs                       # http://127.0.0.1:5178
node web/build.mjs https://your.address   # static site in web/dist
node test/geom.test.mjs                   # geometry tests
gradle assembleRelease                    # Android app (JDK 17, SDK 35, Gradle 8.11.1)
```

The web version and the Android app share the same code in `app/src/main/assets`. Notes on sign terms and sources are in [README.ko.md](README.ko.md) (Korean).

## Credits

- Sample storefront photo by [Maria Lupan](https://unsplash.com/@luandmario) on [Unsplash](https://unsplash.com/photos/x2SdB_gN6wo) ([Unsplash License](https://unsplash.com/license))
- How-it-works pictures made with Adobe Firefly and edited afterwards
- [three.js](https://threejs.org) (MIT), [opentype.js](https://opentype.js.org) (MIT), [Phosphor Icons](https://phosphoricons.com) (MIT), fonts under the SIL Open Font License or Apache 2.0. License texts sit next to the files.

The SignBo code itself has no open-source license yet, so all rights are reserved.
