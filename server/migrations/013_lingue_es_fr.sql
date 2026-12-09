-- Il sito è anche in spagnolo e francese: la lingua dell'utente e della lista
-- d'attesa accetta 'es' e 'fr'. Le email per es/fr restano in inglese.
alter table utente drop constraint if exists utente_lingua_check;
alter table utente add constraint utente_lingua_check check (lingua in ('it','en','es','fr'));
alter table lista_attesa drop constraint if exists lista_attesa_lingua_check;
alter table lista_attesa add constraint lista_attesa_lingua_check check (lingua in ('it','en','es','fr'));
