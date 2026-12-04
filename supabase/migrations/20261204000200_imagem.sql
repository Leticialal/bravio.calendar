-- Versão JPG comprimida do calendário (para "Baixar JPG", prévias e e-mails)
alter table calendar_versions add column if not exists image_path text;
