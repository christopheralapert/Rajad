# Andmebaasi muudatused

Tee enne muudatusi täielik varukoopia või eksport. Kontrolli, et saad selle taastada. Salvesta radade ja arvustuste arv, õigused, turbereeglid, RLS-i olek ja funktsioonide seaded.

Tühjas baasis loo PostGIS-iga [skeem](schema.sql). Olemasoleva tootmisbaasi järjekord on **004 → 001 → 002**. Käivita iga rakendamata fail tervikuna Supabase’i SQL Editoris. Vea korral peatu.

1. [004 – duplikaadid](migrations/004_remove_duplicate_trails.sql) sobib ainult vastavale tootmisandmestikule. Skript varundab eemaldatavad read tabelisse `maintenance.removed_duplicate_tracks`, seob arvustused säilivate radadega ja eemaldab 199 duplikaati. Arvude lahknevus katkestab tehingu. Kontrolli, et radu jäi 199 võrra vähem ja arvustuste arv ei muutunud. Ära käivita seda tühjas baasis ega teist korda.
2. [001 – kaanepildid](migrations/001_clear_broken_covers.sql) tühjendab katkised `/uploads/`-viited. Kontrolli tulemust faili alguse valikpäringuga.
3. [002 – reataseme turve](migrations/002_rls.sql) piirab otsest ligipääsu tabelitele. Käivita esmalt faili päises olev päring API andmebaasirolliga. Iga tabeli `api_access` peab olema `true` ja rollil peavad olema vajalikud SQL-õigused. Vaata üle ja lahenda vastuolud olemasolevate kliendipoliitikatega. Pärast käivitamist kontrolli radade lugemist API kaudu.

## Valikuline modereerimine

Rakenda [003](migrations/003_review_moderation.sql) enne `REVIEW_MODERATION=true` seadmist. Taaskäivita API pärast skeemi või seadistuse muutmist. Olemasolevad arvustused saavad oleku `approved`. Uued jäävad modereerimisel ootele (`pending`).

Ava Supabase’i Table Editoris `public.reviews`, filtreeri ootel kirjed ja kontrolli teksti ning pilte. Avaldamiseks vali `approved`, peitmiseks `hidden`. Avaliku konteineri fotod jäävad otselingiga kättesaadavaks. Vaikeseade `REVIEW_MODERATION=false` avaldab uued arvustused kohe ja säilitab varasemad olekud.

## Taastamine

Peata kirjutamine ja säilita vahepealsed muudatused. Kontrolli täisvarukoopiat eraldi baasis, taasta andmed ja õigused ning võrdle ridade arve ja arvustuste seoseid. Skeemi `maintenance` koopia üksi ei taasta varasemaid seoseid ega õigusi. Enne kirjutamise lubamist korda [paigalduse kontrolle](../../docs/PAIGALDUS.md).

## Arvustuste sulgemine

Tootmisbaasis keelab uued arvustused trigger, mis loeb tabeli `public.app_settings` reas `1` välja `reviews_locked`. Kui väärtus on `true`, vastab API koodiga 403 ja vorm teatab, et arvustuste lisamine on suletud. Avamiseks muuda väärtus Supabase’i Table Editoris `false`-iks.
