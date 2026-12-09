-- Nazionalità del coach (codice paese ISO a due lettere) e lingue in cui fa
-- coaching come codici ISO 639-1 ("it", "en", ...), così il pilota può
-- filtrare. Le lingue scritte a mano finora si convertono nei codici; quello
-- che non si riconosce si toglie (il coach lo riaggiunge dal profilo).
alter table profilo_coach add column nazionalita char(2) check (nazionalita ~ '^[A-Z]{2}$');

update profilo_coach set lingue = array(
  select distinct c from (
    select case lower(trim(x))
      when 'italiano' then 'it' when 'italian' then 'it'
      when 'inglese' then 'en' when 'english' then 'en'
      when 'spagnolo' then 'es' when 'español' then 'es' when 'spanish' then 'es'
      when 'francese' then 'fr' when 'français' then 'fr' when 'french' then 'fr'
      when 'tedesco' then 'de' when 'deutsch' then 'de' when 'german' then 'de'
      when 'portoghese' then 'pt' when 'português' then 'pt' when 'portuguese' then 'pt'
      when 'olandese' then 'nl' when 'nederlands' then 'nl' when 'dutch' then 'nl'
      else lower(trim(x)) end as c
    from unnest(lingue) x
  ) t where c ~ '^[a-z]{2}$')
where cardinality(lingue) > 0;
