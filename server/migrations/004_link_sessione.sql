-- Dove si svolgono le sessioni del coach (Discord, Zoom o Google Meet),
-- finché CORDA non avrà una videochiamata sua. Lo vedono solo i piloti
-- che hanno una sessione con quel coach.
alter table profilo_coach add column link_sessione text;
