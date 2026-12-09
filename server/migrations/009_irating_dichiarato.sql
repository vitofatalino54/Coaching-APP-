-- iRating e licenza dichiarati dal pilota, finché iRacing non riapre il
-- collegamento dell'account: si mostrano come "dichiarato", mai come verificati.
alter table profilo_pilota add column irating int check (irating between 1 and 15000);
alter table profilo_pilota add column licenza char(1) check (licenza in ('R','D','C','B','A','P'));
