-- Settori ufficiali della pista, come li definisce iRacing (SplitTimeInfo):
-- inizio di ogni settore in frazione di giro (0 = traguardo). Li manda l'app.
alter table tele_sessione add column if not exists settori jsonb;
