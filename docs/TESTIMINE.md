# Testimine

Kasuta Node.js 22 ja [kohaliku käivituse juhendit](../README.md). Kui sõltuvused on olemas, käivita projekti juurkaustas järgmised käsud.

```sh
npm --prefix web test
npm --prefix server test
npm --prefix web run typecheck
npm --prefix server run typecheck
```

Mõlemad testikomplektid kasutavad Node.js-i testiraamistikku `node:test`. Veeb kompileerib testid TypeScriptiga, server kasutab `tsx`-i. API testides on andmebaas ja failide kirjutamine asendatud testifunktsioonidega. [CI](../.github/workflows/ci.yml) kontrollib ka mõlema rakenduse ehitamist.

| Testid | Mida kontrollida |
| --- | --- |
| [Rajaandmed](../web/src/__tests__/track.test.ts) | ET/EN väljad, koordinaatide järjekord, puuduvad väärtused ja rajajoon |
| [Otsing ja filtrid](../web/src/__tests__/filterUtils.test.ts) | Nimi, kirjeldus, asukoht, pikkus, filtrite koosmõju, valikute säilimine URL-is ja sortimine algandmeid muutmata |
| [Pildiaadressid](../web/src/__tests__/apiUrl.test.ts) ja [rajakaardid](../web/src/__tests__/trackPresentation.test.ts) | Aadresside ühendamine ja esiletõstetud radade valik |
| [API](../server/test/api.test.mjs) | Vigased päringud, andmebaasivead, arvustused, päringupiirangud ja piltide kontroll |

## Käsitsi kontroll

1. Käivita arendusserverid käsuga `npm run dev` eraldi terminalides kaustades `server` ja `web`. Veebis kasuta [kohaliku juhendi](../README.md) hostiseadet.
2. Ava leht arvutis ja telefonis. Vaheta keelt ning kontrolli menüüd, filtrite tekste ja raja andmeid.
3. Otsi olemasolevat rada nimeosa järgi. Lisa pikkusefilter, muuda sortimist ja värskenda lehte. Kontrolli tulemusi ja valikute säilimist.
4. Ava kaart ja võrdle alguspunkti ning rajajoont API andmetega. Kontrolli ka klaviatuuriga liikumist ja fookuse nähtavust.

## Jõudlus

Kasuta [tootmisversiooni](PAIGALDUS.md) avalehte ja kaarti. Ava Chrome’i arendustööriistades Lighthouse ja mõõda mõlemat lehte eraldi režiimides Mobile ja Desktop. Märgi üles, kas Render alles käivitus. Esimene päring võib võtta kuni minuti.

Salvesta HTML- või PDF-raport koos kuupäeva, lehe, seadme ja tulemustega (Performance, Accessibility, Best Practices, SEO). Võrdle samadel tingimustel tehtud mõõtmisi. Uuri aeglase laadimise korral piltide ja skriptide mahtu ning API vastuseaega.

## Avatud auditileiud

Serveri `zod 3` ja veebi `i18next 23` vajavad üleminekut uuele põhiversioonile. Pärast uuendamist korda teste ning kontrolli eriti sisendi valideerimist ja keelevahetust.
