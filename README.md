# 🎡 The Wheel of Boredom

A prize wheel where every prize is awful.

This is a desktop app for macOS, Windows and Linux. You spin the wheel, and it picks one of 882 of the lowest-rated movies on Letterboxd. You then watch that movie. There is no appeals process.

![The wheel, loaded with 24 terrible movies](docs/wheel.png)

## Contents

- [Features](#-features)
- [Getting started](#-getting-started)
- [Settings](#settings)
- [How the draw works](#how-the-draw-works)
- [Development](#development)
- [Frequently asked questions](#frequently-asked-questions)
- [Data and credits](#data-and-credits)

## 🍿 Features

- A wheel with 24 different movies on every spin, none of which are the good one
- A banner for each pick with the plot, where one exists, plus IMDb and Rotten Tomatoes scores, user reviews and a trailer search on YouTube, so that you can make an informed mistake
- One-click playback of movies in a local or network folder, for people who own these on purpose
- A custom shortcut button, for example to qBittorrent on your NAS
- A history of every pick, in case it is ever needed as evidence
- A sad trombone, which can be turned off, although the feeling remains

## 🚀 Getting started

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

To build an installer for the system you are on, run the command below and look in `dist/`.

```bash
npm run dist
```

The **Build** workflow under the repo's Actions tab builds all three systems. The installers are not signed with a paid certificate, so macOS and Windows will warn you the first time you open the app.

## Settings

| Setting | What it does |
|---|---|
| Folder | Where your movies are. Takes local paths, mounted drives, `\\NAS\Movies` and `smb://nas/movies`. Connect to a network share in your system first. |
| File names look like | The naming pattern, `{title} ({year})` by default. Punctuation, accents and case are ignored, and so is extra text after the name. |
| OMDb key | Turns on posters, plots and Rotten Tomatoes scores. [Get one for free](https://www.omdbapi.com/apikey.aspx). Without it you still get IMDb ratings. |
| Your shortcut | Any address. `{title}`, `{year}` and `{imdb}` are filled in with the pick. |

Settings, history and cached posters stay on your computer. Nobody else has to know.

## How the draw works

Each wheel is 24 movies drawn at random from those not yet shown, and the winner is a random slot on that wheel. All 24 are then flagged and stay away until every movie has been shown. The app tells you when that happens, suggests going outside, and starts a new round. No movie is ever on two wheels in a row.

Randomness comes from the operating system's secure generator without modulo bias. This is more care than went into most of the movies. Every movie has exactly the same chance on any given spin, which [`test/deck.test.ts`](test/deck.test.ts) proves on a small deck by checking every possible outcome. If you keep getting Winnie-the-Pooh slasher films, that is between you and the universe.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app with live reload |
| `npm test` | Unit tests |
| `npm run test:e2e` | Builds the app and plays it from start to finish |
| `npm run typecheck` | Type checks everything |

The main process is in `src/main`, the interface in `src/renderer`, and the movie list in `resources/movies.json`.

## Frequently asked questions

**Can I spin again if I don't like the result?**
Yes. The next movie is also bad.

**Is there a filter for good movies?**
The list has been filtered for good movies. They were removed.

**How long does it take to see everything on the wheel?**
About 37 spins. Watching all 882 movies takes considerably longer and is not recommended by anyone.

**Who is this for?**
People who have scrolled through a streaming service for 45 minutes and would like to be punished for it.

**Did the developer watch any of these?**
Yes. He has asked not to discuss it.

**Does the developer recommend any of the movies?**
No.

**Is this program for me?**
I don't know. Are you bored? Do you just want to spin a wheel because your brain is fried from endless scrolling or gambling? Do you genuinely have nothing better to do? Then sure it's for you

**Did the developer watch any of these?**
Yes. He has asked not to discuss it.

**Does the developer recommend any of the movies?**
No.

**Is this program for me?**
I don't know.

- Are you bored?
- Do you just want to spin a wheel because your brain is fried from endless scrolling or gambling and your dopamine receptors fried?
- Do you genuinely have nothing better to do?

If the answer was yes to any of these then the answer is maybe to your question.

## Data and credits

- Movie lists, compiled by two people who have suffered enough: [The Anti-Letterboxd 500](https://letterboxd.com/louferrigno/list/the-anti-letterboxd-500/) by louferrigno and [The Anti-Letterboxd 500 but it has the same rules as the Official Top 500](https://letterboxd.com/ur_mom_lol/list/the-anti-letterboxd-500-but-it-has-the-same/) by ur_mom_lol, merged without duplicates
- Movie data: [OMDb](https://www.omdbapi.com), licensed CC BY-NC 4.0
- Ratings fallback: [IMDb non-commercial datasets](https://developer.imdb.com/non-commercial-datasets/)
- IDs: [Wikidata](https://www.wikidata.org)

For personal, non-commercial use. Not affiliated with Letterboxd, IMDb or Rotten Tomatoes, whose logos belong to them.
