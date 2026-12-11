# Gole Awareness licence register

Every third party item the product ships, loads or embeds, with its licence and what the licence asks of us.
Source of truth for asset folders: `assets/CREDITS.txt` and `assets/env/CREDITS.txt`. Update this register in the
same commit as any new asset, library, font or embed. Allowed licences: CC0, CC BY (credit recorded), MIT,
Apache 2.0, BSD, SIL OFL, Unsplash or Pexels licence. Never non-commercial, no-derivatives, editorial only or unclear.

Last reviewed: 11 December 2026 (release agent).

## Code

| Item | Version | Where | Licence | Obligation | Status |
|---|---|---|---|---|---|
| three.js (core, GLTFLoader, SkeletonUtils, BufferGeometryUtils) | 0.187.0 | loaded from cdn.jsdelivr.net via the import map in `index.html` | MIT, (c) 2010 to 2026 three.js authors | Keep the copyright and licence notice; jsDelivr serves the files with their headers intact | OK |
| meshoptimizer decoder (`examples/jsm/libs/meshopt_decoder.module.js`) | bundled with three 0.187.0 | GLB decoding in `app/assets.js` | MIT, (c) Arseny Kapoulkine | Same as above | OK |
| zxcvbn common password list (`vendor/zxcvbn/common-passwords.mjs`) | data from commit 67c4ece9 (2017) | top 1000 entries of `data/passwords.txt`, used by the password lab estimator in `shared/crack.mjs` (the estimator itself is original code) | MIT, (c) 2012 to 2016 Dan Wheeler and Dropbox, Inc.; list derived from the Xato password corpus | Keep `vendor/zxcvbn/LICENSE.txt` with the file | OK |
| South Africa map outline and district lines (`app/zamap.js`) | simplified | incident map | Derived from Code for Germany click_that_hood `south-africa.geojson` (repository MIT licence) | Credit kept in the file header | NEEDS IKE: confirm the upstream boundary data licence (click_that_hood collects data from many sources) |
| Gole Awareness application code (`app/`, `shared/`, `api/`, `data.js`) | | | Proprietary, Gole Africa | | OK |

## Fonts (Google Fonts, loaded from fonts.googleapis.com and fonts.gstatic.com)

| Family | Used for | Licence | Status |
|---|---|---|---|
| Archivo | display headings | SIL Open Font Licence 1.1 | OK |
| Inter | body text | SIL Open Font Licence 1.1 | OK |
| Sora | display text, 3D sign textures, kit | SIL Open Font Licence 1.1 | OK |
| Josefin Sans | awareness kit posters | SIL Open Font Licence 1.1 | OK |
| JetBrains Mono | code and addresses in scenarios | SIL Open Font Licence 1.1 | OK |

OFL allows commercial use, embedding and self hosting. Self hosting is recommended (see release report) so that no visitor IP address goes to Google.

## 3D models

| Folder | Source | Author | Licence | Status |
|---|---|---|---|---|
| `assets/characters/` | Ultimate Modular Men and Women | Quaternius (quaternius.com) | CC0 1.0 | NEEDS IKE: files were taken from a third party GitHub copy (Gearfix22/vo-nile-qissa); re-download from quaternius.com to prove provenance |
| `assets/k/` | Furniture Kit 2.0 | Kenney (kenney.nl) | CC0 1.0 | OK |
| `assets/kc/` | Car Kit | Kenney (kenney.nl) | CC0 1.0 | OK |
| `assets/kf/` | KayKit Furniture Bits | Kay Lousberg (kaylousberg.com) | CC0 1.0 | OK |
| `assets/kr/` | KayKit Restaurant Bits | Kay Lousberg | CC0 1.0 | OK |
| `assets/kcb/` | KayKit City Builder Bits | Kay Lousberg | CC0 1.0 | OK |
| `assets/people/*.glb`, `assets/people/anim/` | Microsoft Rocketbox Avatar Library, converted with FBX2glTF, some skin textures recoloured | Microsoft | MIT | OK. Keep the MIT notice: "Copyright (c) Microsoft Corporation" (github.com/microsoft/Microsoft-Rocketbox). README notes four stand-in copies (adult-f05, adult-m04, biz-f01, biz-f02) in this test copy only |

## Images and textures

| File or folder | Source | Licence | Status |
|---|---|---|---|
| `assets/portraits/rb-*.webp`, `adult-*`, `biz-*` | Rendered from Microsoft Rocketbox avatars | MIT | OK |
| `assets/portraits/v-*.webp` | Rendered from VALID, Validated Avatar Library for Inclusion and Diversity (Tiffany Do and colleagues, University of Central Florida and Google), github.com/google/valid-avatar-library | MIT | OK |
| `assets/env/blouberg_sunrise.jpg` | "Blouberg Sunrise 2" HDRI by Greg Zaal, Poly Haven (via three.js examples) | CC0 1.0 | OK |
| `assets/env/hardwood2_*.jpg` | three.js example textures | Shipped in the MIT three.js repository | NEEDS IKE: three.js does not name an author for these textures; replace with a CC0 Poly Haven or ambientCG wood texture if certainty is needed |
| `assets/brand/*` | Gole emblem and favicon | Gole Africa own brand | OK |
| South African flag (inline SVG in `index.html`) | National symbol, drawn in code | Not a copyright licence question; national symbols must be used respectfully and not to suggest government endorsement | NEEDS IKE: confirm the "Sovereign, Hosted in South Africa" flag badge is acceptable in marketing use |

## Audio

| Item | Source | Licence | Status |
|---|---|---|---|
| Narration | Browser speech synthesis on the learner's device (and pre-rendered files under `audio/` if added later) | Device voices are licensed to the device owner; any pre-rendered voice must record its engine and licence here | Add entries when the VOICE agent adds rendered audio |

## Video embeds (not hosted by Gole)

Course videos play from YouTube in its privacy enhanced player (youtube-nocookie.com). Nothing is downloaded or rehosted; each channel keeps all rights and each video is credited to its channel with a link back (see `app/videos.js`). Embedding is permitted by the YouTube Terms of Service for videos whose owners allow embedding. Run `release-linkcheck.mjs` before each release; a video whose owner turns off embedding must be swapped out.

Channels embedded: CISA (US Cybersecurity and Infrastructure Security Agency), Get Cyber Safe (Government of Canada), SABC News, News24, Africanews, Cybersecurity Tutorials, US Department of Homeland Security, Polokwane Review Observer, Clym, Motherboard, KVUE News, Group-IB, Lydia and Andre Vorster (eXp Realty), FOX Carolina News.

## Linked content

- Live headlines (`api/news.js`): headline text and a link to the publisher's article, from MyBroadband, Google News and Bing News RSS feeds, each credited to its publisher. No article text or images are copied.
- Course sources (`sources` in `data.js`, 73 addresses): links to CISA, NCSC (UK), popia.co.za, OWASP, SABRIC, SARS, SAnews and South African news articles. Linked, not copied.
