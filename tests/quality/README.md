# Quality checks (run before every push to main)

Run against a local copy (`http-server -p 8080 -c-1 -s .`) with a local test account in `GS_TEST_EMAIL` / `GS_TEST_PW`.

- `no-repeat.mjs`: no repeated wording anywhere. Reads every learner-facing line in `data.js` and every line the app speaks from code, and fails on an exact repeat or on two lines that share a run of 7 or more words. Each course's own wording for the lines around the lessons lives in `course.phrases` (host intro, level intros, how-to, next episode, retry, try again), and each game's feedback in `segment.phr`. Add new wording there, never as a shared line in code. `--json` lists what repeats.
- `cast-and-voice.mjs <repo>`: voice matches each character's gender, nobody appears twice in a room, no self-talk, intro length, every line recorded.
- `r9.mjs W H list.txt out.json`: plays every step of every lesson. In conversations: the speaker is in the room (or on a call), faces a listener, the listeners face the speaker, every line has a studio recording. Everywhere: nobody walks into or stands inside furniture. Checked ten times a second inside the page.
- `r9sweep.mjs W H out.json`: every pick-an-object game: each glowing object is on screen and no panel, caption or button covers it. Run on all 18 devices.

The 18 devices: phones 360x800, 375x667, 390x844, 393x873, 412x915, 430x932; tablets 768x1024, 820x1180, 834x1194, 800x1280, 1180x820, 1024x768; laptops 1280x720, 1280x800, 1366x768, 1440x900, 1536x864, 1920x1080.
