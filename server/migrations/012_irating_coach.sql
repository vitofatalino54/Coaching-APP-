-- iRating del coach, dichiarato da lui alla registrazione e aggiornabile dal
-- profilo. Finché iRacing tiene chiuse le API è l'unico dato di livello su
-- cui i piloti scelgono il coach; la data dice quanto è recente.
alter table profilo_coach add column irating integer check (irating between 1 and 15000);
alter table profilo_coach add column irating_aggiornato_il timestamptz;
