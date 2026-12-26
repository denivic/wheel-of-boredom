# 🎡 The Wheel of Boredom

A desktop app for macOS, Windows and Linux that ends the "what do we watch" debate badly. Spin a prize wheel and it picks one of 882 of the lowest-rated movies on Letterboxd.

![The wheel, loaded with 24 terrible movies](docs/wheel.png)

## Contents

- [Features](#-features)
- [Getting started](#-getting-started)
- [Settings](#settings)
- [How the draw works](#how-the-draw-works)
- [Development](#development)
- [Data and credits](#data-and-credits)

## 🍿 Features

- A wheel with 24 fresh movies on every spin
- A banner for each pick with the plot, IMDb and Rotten Tomatoes scores, user reviews and a trailer search on YouTube
- One-click playback of movies in a local or network folder
- A custom shortcut button, for example to qBittorrent on your NAS
- A history of every pick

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

Settings, history and cached posters stay on your computer.

## How the draw works

Each wheel is 24 movies drawn at random from those not yet shown, and the winner is a random slot on that wheel. All 24 are then flagged and stay away until every movie has been shown. The app tells you when that happens and starts a new round. No movie is ever on two wheels in a row.

Randomness comes from the operating system's secure generator without modulo bias. Every movie has exactly the same chance on any given spin, which [`test/deck.test.ts`](test/deck.test.ts) proves on a small deck by checking every possible outcome.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app with live reload |
| `npm test` | Unit tests |
| `npm run test:e2e` | Builds the app and plays it from start to finish |
| `npm run typecheck` | Type checks everything |

The main process is in `src/main`, the interface in `src/renderer`, and the movie list in `resources/movies.json`.

## Data and credits

- Movie lists: [The Anti-Letterboxd 500](https://letterboxd.com/louferrigno/list/the-anti-letterboxd-500/) by louferrigno and [The Anti-Letterboxd 500 but it has the same rules as the Official Top 500](https://letterboxd.com/ur_mom_lol/list/the-anti-letterboxd-500-but-it-has-the-same/) by ur_mom_lol, merged without duplicates
- Movie data: [OMDb](https://www.omdbapi.com), licensed CC BY-NC 4.0
- Ratings fallback: [IMDb non-commercial datasets](https://developer.imdb.com/non-commercial-datasets/)
- IDs: [Wikidata](https://www.wikidata.org)

For personal, non-commercial use. Not affiliated with Letterboxd, IMDb or Rotten Tomatoes, whose logos belong to them.
