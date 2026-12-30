# Rajade paigaldamine

Paigalda esmalt Supabase’i andmebaas, siis Renderi API ja lõpuks cPaneli veeb. Selles cPanelis puudub Node.js-i tööriist.

## 1. Varukoopiad ja Supabase

Enne muudatusi tee andmebaasi täielik varukoopia või eksport ja kontrolli taastamisvõimalust. Salvesta tabelite ridade arvud, Renderi toimiv versioon ning cPaneli `public_html/Rajad` senine sisu koos peidetud `.htaccess`-iga väljaspool avalikku kataloogi.

Luba Supabase’is PostGIS. Tühjas baasis käivita SQL Editoris [skeem](../server/sql/schema.sql). Loo Storage’is avalik konteiner `review-images`. Pildid on otselingiga nähtavad.

Olemasolevas tootmisbaasis käivita [migratsioonid](../server/sql/migrations/) ükshaaval järjekorras **004 → 001 → 002**. Jäta juba rakendatud sammud vahele.

1. **004** kopeerib 199 duplikaati skeemi `maintenance` ja eemaldab need. Kui ridade arvud erinevad oodatust, katkeb tehing. Kontrolli, et radu on 199 võrra vähem ja arvustuste arv jäi samaks. Tühjas baasis jäta see samm vahele.
2. **001** tühjendab katkised kaanepiltide viited.
3. **002** lülitab sisse reataseme turbe (RLS). Enne käivitamist kontrolli API rolli õigusi [SQL-juhendi](../server/sql/README.md) järgi.

**003** on valikuline. Rakenda see enne arvustuste modereerimise lubamist. Vea korral peatu ja kontrolli baasi seisu.

## 2. Render

Vali [hoidla](https://github.com/christopheralapert/Rajad) ja avaldatav haru. Loo või uuenda Node.js-i veebiteenus tasuta paketis (Free).

| Seade | Väärtus |
| --- | --- |
| Root Directory | `server` |
| Build Command | `npm install --include=dev && npm run build` |
| Start Command | `npm start` |

Lisa muutujad Renderi juhtpaneeli jaotises **Environment**. Sisesta teenusevõti ainult seal. Hoia võtmed ja andmebaasi ühendusandmed failidest ja veebirakendusest väljas.

| Muutuja | Väärtus või allikas |
| --- | --- |
| `DATABASE_URL` | Supabase’i PostgreSQL-i ühendusstring |
| `CORS_ORIGIN` | `https://ita24alapert.ita.voco.ee` ilma rajata |
| `DB_SSL` | `verify` |
| `DB_SSL_CA` | Supabase’i juhtpaneelist saadud CA-sertifikaat PEM-vormingus |
| `SUPABASE_URL` | Supabase’i projekti URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase’i salajane võti `sb_secret_…` (API Keys → Secret keys) |
| `SUPABASE_STORAGE_BUCKET` | `review-images` |

Käivita juurutus. Tasuta teenus läheb unerežiimi ja esimene päring võib võtta kuni minuti. [Olekupäring](https://rajad-m0jy.onrender.com/api/health) peab tagastama `{"ok":true}`. Kontrolli eraldi [radade päringut](https://rajad-m0jy.onrender.com/api/tracks), sest ainult see neist kahest loeb andmebaasi.

## 3. Veebi ehitamine ja cPanel

Kopeeri [veebi näidis](../web/.env.production.example) samasse kausta nimega `.env.production`. Määra failis `web/.env.production` avalik API aadress ilma `/api` lõputa.

```dotenv
VITE_API_BASE=https://rajad-m0jy.onrender.com
```

Käivita kohalikus terminalis projekti juurkaustast järgmised käsud.

```sh
cd web
npm ci && npm run build
```

Laadi cPaneli failihalduris kausta `public_html/Rajad` ainult `web/dist` **sisu**. Fail `index.html` peab asuma otse selles kaustas. Kuva peidetud failid ja võrdle vana `.htaccess`-i [Apache’i näidisega](../deploy/public_html.htaccess). Säilita vana koopia ja vajalikud erireeglid. Lisa puuduvad suunamisreeglid või kasuta uuel paigaldusel näidist nimega `.htaccess`. Sea kaustade õigusteks `755` ja failidele `644`.

## 4. Kontroll ja taastamine

Ava [avaleht](https://ita24alapert.ita.voco.ee/Rajad/), vaheta keelt, filtreeri radu ning värskenda [kaardivaadet](https://ita24alapert.ita.voco.ee/Rajad/map). Kontrolli olemasolevate fotode laadimist. Veateate 404 korral kontrolli ümbersuunamisreegleid, CORS-i vea korral veebilehe päritolu ja Renderi seadistust.

Kui väljalase ei tööta, taasta cPaneli eelmine sisu koos vana `.htaccess`-iga. Renderis vali eelmine töötav juurutus ja taasta muutunud keskkonnaseaded. Andmevea korral peata kirjutamine, säilita pärast varundamist lisandunud andmed ja taasta baas [SQL-juhendi](../server/sql/README.md) järgi. Korda API ja veebi kontrolle.
