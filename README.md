<!-- HEADER -->
<div align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=gradient&height=200&section=header&text=Gacha%20Hub&fontSize=64&animation=fadeIn&fontAlignY=38&desc=Pull%20smarter.%20Build%20better.&descAlignY=58&descAlign=50" alt="Gacha Hub" />

  <a href="https://pity-simulator-three.vercel.app/">
    <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=22&pause=1000&color=F7159C&center=true&vCenter=true&random=false&width=480&lines=Simulate+your+gacha+pulls;Live+banner+history+for+13+games;Community+builds+and+team+comps;Open+the+live+site" alt="Typing SVG" />
  </a>

  <p>
    <a href="https://github.com/Jonathaneldokusuma/Gacha-Hub/stargazers"><img src="https://img.shields.io/github/stars/Jonathaneldokusuma/Gacha-Hub?style=for-the-badge&color=yellow" alt="Stars" /></a>
    <a href="https://github.com/Jonathaneldokusuma/Gacha-Hub/network/members"><img src="https://img.shields.io/github/forks/Jonathaneldokusuma/Gacha-Hub?style=for-the-badge&color=orange" alt="Forks" /></a>
    <a href="https://github.com/Jonathaneldokusuma/Gacha-Hub/issues"><img src="https://img.shields.io/github/issues/Jonathaneldokusuma/Gacha-Hub?style=for-the-badge&color=red" alt="Issues" /></a>
  </p>
</div>

---

## ✨ About

**Gacha Hub** is a fan-made home for gacha players: a pity simulator with real banner history, plus community builds, team comps and a forum.

**🔗 Live site:** [pity-simulator-three.vercel.app](https://pity-simulator-three.vercel.app/)

**Games:** Genshin Impact · Honkai: Star Rail · Zenless Zone Zero · Wuthering Waves · Arknights · Arknights: Endfield · Neverness to Everness · Blue Archive · NIKKE · Fate/Grand Order · Girls' Frontline 2 · Persona 5: The Phantom X · Chaos Zero Nightmare, plus upcoming games with estimated rates.

## 🚀 Features

* 🎲 **Pity simulator:** soft and hard pity, 50/50 and guarantees, with each game's own rules.
* 🗓️ **Live banner history:** new banners show up by themselves, with official banner art, rate-up units and every banner category (character, weapon/light cone, Chronicled…).
* 🛠️ **Builds:** pick the character, weapons and gear sets from picture grids, then add stats and notes. Players vote.
* 👥 **Team comps:** 2–6 members with portraits, roles, swaps and rotation.
* 💬 **Forum:** a board per game plus General, with picture uploads, quotes, links and bold.
* ✏️ **Community banner edits:** players suggest fixes and the admin approves them.
* 🛡️ **Admin panel:** review queue, reports, hide/feature/pin/lock, bans and moderators.

## 💻 Tech stack

<div align="center">
  <a href="https://skillicons.dev"><img src="https://skillicons.dev/icons?i=react,ts,vite,css,postgres,vercel&perline=6" alt="React, TypeScript, Vite, CSS, Postgres, Vercel" /></a>
</div>

React 19 + TypeScript + Vite on the front, Vercel Edge Functions in `api/`, Neon Postgres for accounts and posts, and Vercel Blob for uploaded pictures.

## 🛠️ Run it locally

```bash
git clone https://github.com/Jonathaneldokusuma/Gacha-Hub.git
cd Gacha-Hub
npm install
npm run dev
```

The simulator works on its own. For accounts, builds and the forum, run `vercel dev` with the project's environment variables (`DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `ADMIN_USERNAMES`, `ADMIN_SETUP_CODE`).

Refresh the bundled data:

```bash
npm run banners:snapshot   # banner history
npm run catalog            # characters, weapons and gear sets with pictures
```

A GitHub Action runs both every 6 hours.

## 🙏 Data sources

Banner history from [bannerhistory.app](https://bannerhistory.app). Pictures and item lists from [Project Amber](https://gi.yatta.moe) (Genshin), [StarRailRes](https://github.com/Mar-7th/StarRailRes) (Star Rail), [Enka.Network](https://enka.network) (Genshin, ZZZ), [Encore](https://encore.moe) (Wuthering Waves), [SchaleDB](https://schaledb.com) (Blue Archive), [Atlas Academy](https://atlasacademy.io) (FGO), [ArknightsGameResource](https://github.com/yuanyan3060/ArknightsGameResource) and the official game wikis.

Fan-made and not affiliated with any game publisher. All game names and art belong to their owners.
