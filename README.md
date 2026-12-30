# Rajad

Leia Eesti matkarada nime, asukoha ja pikkuse järgi. Rajad töötab eesti ja inglise keeles nii arvutis kui ka telefonis.

[Ava Rajad](https://ita24alapert.ita.voco.ee/Rajad/) · [Lähtekood](https://github.com/christopheralapert/Rajad) · [Paigaldus](docs/PAIGALDUS.md) · [Testimine](docs/TESTIMINE.md)

Tasuta Renderi server läheb jõudeolekul unerežiimi. Esimene päring võib võtta kuni minuti.

| Avaleht | Kaart |
| --- | --- |
| ![Avaleht](docs/screenshots/avaleht.png) | ![Rajad kaardil](docs/screenshots/kaart.png) |
| **Filter** | **Mobiilivaade** |
| ![Radade filtreerimine](docs/screenshots/filter.png) | <img src="docs/screenshots/mobiil.png" alt="Rajad telefonis" width="180"> |

## Võimalused

- Otsi nime, maakonna või kirjelduse järgi. Kombineeri filtreid ja järjesta rajad pikkuse järgi.
- Vaata kaardil alguspunkti ja olemasolu korral rajajoont.
- Loe arvustusi, hinda rada ja lisa arvustusele fotosid.

## Arhitektuur

| Teenus | Ülesanne | Tehnoloogia |
| --- | --- | --- |
| cPanel | Teenindab staatilist veebirakendust | React 18, TypeScript, Vite 6, React Leaflet, i18next |
| Render | Pakub radade, arvustuste ja fotode API-t | Node.js, Express 4, TypeScript, pg, Zod |
| Supabase | Hoiab radasid, ruumiandmeid, arvustusi ja fotosid | PostgreSQL, PostGIS, Storage |

## Kohalik käivitamine

Vaja on Node.js 22, npm-i ja Docker Compose’i. Alusta projekti juurkaustas. [Compose](docker-compose.yml) käivitab ainult andmebaasi.

```sh
docker compose up -d
docker compose exec db pg_isready -U postgres -d estonia_trails
cd server
npm ci
```

Kopeeri [serveri näidis](server/.env.example) samasse kausta nimega `.env`. Kasuta `DATABASE_URL`-is kohaliku andmebaasi aadressi `127.0.0.1:5432`. Sea `DB_SSL=disable`, `PORT=3001` ja `CORS_ORIGIN=http://127.0.0.1:3000`. Jäta Supabase’i ühendus ja võti tühjaks.

Kui andmebaas võtab ühendusi vastu, käivita serveri kaustas järgmised käsud. Import vajab internetiühendust. Nii esmasel täitmisel kui ka kordusimpordil tee kõigepealt prooviimport. See kontrollib kõiki kihte, näitab iga kihi muudatuste arvu ja pöörab tehingu tagasi. Kontrolli tulemusi enne salvestamist.

```sh
npm run db:init
npm run import:maaamet:wfs
# Alles pärast kontrollimist
npm run import:maaamet:wfs -- --apply
npm run dev
```

Salvestamiseks sobib ka `npm run import:maaamet:wfs:apply`. Enne muutmist kopeeritakse kihtide senised read tabelisse `maintenance.tracks_before_import_<yyyymmdd_hhmmss>` (UTC). Allikast kadunud arvustusteta rajad liiguvad tabelisse `maintenance.removed_stale_tracks`. Arvustustega rajad jäävad alles. Kui mõne kihi päring nurjub, kiht on tühi või ridu on alla 80% senisest arvust, katkeb import muudatusi salvestamata.

Teises terminalis alusta samuti juurkaustast. Jäta `VITE_API_BASE` kohalikus arenduses tühjaks, et Vite edastaks API päringud serverile.

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1
```

Ava [rakendus](http://127.0.0.1:3000/) ja kontrolli [API olekut](http://127.0.0.1:3001/api/health). Täielik tootmiskeskkonna muutujate loend on [paigaldusjuhendis](docs/PAIGALDUS.md).

## Testid

Käivita juurkaustas `npm --prefix web test` ja `npm --prefix server test`. [Testimisjuhend](docs/TESTIMINE.md) kirjeldab ka käsitsi kontrolli ja jõudluse mõõtmist.

## Projekti struktuur

```text
.
├── web/
│   └── src/          kasutajaliides, tõlked ja testid
├── server/
│   ├── src/          API
│   ├── scripts/      andmebaasi loomine ja import
│   ├── sql/          skeem ja migratsioonid
│   └── test/         API testid
├── deploy/           Apache’i ümbersuunamisreeglid
└── docs/             juhendid ja kuvatõmmised
```

## Andmed ja litsentsid

Rajad imporditakse Maa- ja Ruumiameti WFS-teenuse [kontrollitud kihtidest](server/src/verified-trail-layers.mjs). Aluskaart pärineb OpenStreetMapist (ODbL). Vaata [allikaid ja litsentse](ATTRIBUTIONS.md).

## English summary

[Rajad](https://ita24alapert.ita.voco.ee/Rajad/) is a bilingual hiking guide for Estonia. Search and filter trails, explore routes on a map and share reviews with photos. The first request may take up to a minute.
