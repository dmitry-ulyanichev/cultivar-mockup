-- Breeder code.
--
-- A short uppercase mnemonic shown inline wherever the mockup identifies a
-- breeder, e.g. "Gorilla Cookies Auto (FB)" or "Fast Buds (FB)". It is a
-- property of the breeder, not the strain, so it lives on `breeders`.

alter table breeders
  add column code text;

update breeders b
   set code = v.code
  from (values
    ('Barney''s Farm', 'BF'),
    ('Dutch Passion', 'DP'),
    ('Fast Buds', 'FB'),
    ('Green House Seeds', 'GHS'),
    ('Humboldt Seed Co.', 'HSC'),
    ('Mephisto Genetics', 'MG'),
    ('Royal Queen Seeds', 'RQS'),
    ('Sweet Seeds', 'SS')
  ) as v(name, code)
 where b.name = v.name;

alter table breeders
  alter column code set not null,
  add constraint breeders_code_unique unique (code),
  add constraint breeders_code_format check (code ~ '^[A-Z0-9]{2,6}$');
