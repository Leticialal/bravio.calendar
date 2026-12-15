-- Tipo de aviso: texto que aparece na arte padrão e no e-mail ("Aviso de vencimento", "Comunicado"…)
alter table notices add column if not exists label text;
alter table notices drop constraint if exists notices_label_length;
alter table notices add constraint notices_label_length check (label is null or char_length(label) between 1 and 40);
