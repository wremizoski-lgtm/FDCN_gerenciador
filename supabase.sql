-- FDCN: rode tudo uma vez no SQL Editor de um projeto Supabase NOVO (não use o da loja).
create table perfis (id uuid primary key references auth.users on delete cascade, nome text, telefone text, email text, admin boolean not null default false);
create table config (id int primary key, telefone text, instagram text, facebook text);
create table obras (id uuid primary key default gen_random_uuid(), nome text not null, cliente_id uuid references perfis on delete set null,
  cliente_exibicao text, bairro text, etapa text not null default 'Demolição', portfolio boolean not null default false, criado_em timestamptz default now());
create table obra_valores (id uuid primary key references obras on delete cascade, mao_obra numeric not null default 0);
create table fotos (id uuid primary key default gen_random_uuid(), obra_id uuid not null references obras on delete cascade, path text not null, criado_em timestamptz default now());
create table materiais (id uuid primary key default gen_random_uuid(), obra_id uuid not null references obras on delete cascade, nome text not null, descricao text,
  quantidade numeric not null, unidade text, valor numeric not null, data date not null, pago_por text not null default 'FDCN', criado_em timestamptz default now());
create table colaboradores (id uuid primary key default gen_random_uuid(), obra_id uuid not null references obras on delete cascade, nome text not null, funcao text,
  forma text not null, valor numeric not null, criado_em timestamptz default now());
create table adiantamentos (id uuid primary key default gen_random_uuid(), obra_id uuid not null references obras on delete cascade, valor numeric not null, data date not null, forma text, criado_em timestamptz default now());
create table pagamentos (id uuid primary key default gen_random_uuid(), obra_id uuid not null references obras on delete cascade,
  colaborador_id uuid references colaboradores on delete cascade, valor numeric not null, data date not null, obs text, criado_em timestamptz default now());
create table publicacoes (id uuid primary key default gen_random_uuid(), tipo text not null, path text not null, legenda text, criado_em timestamptz default now());
create table precos (id uuid primary key default gen_random_uuid(), categoria text not null, servico text not null, unidade text, valor numeric, visivel boolean not null default true, criado_em timestamptz default now());

create function is_admin() returns boolean language sql security definer set search_path = public stable as
$$ select coalesce((select admin from perfis where id = auth.uid()), false) $$;

-- cria o perfil no cadastro (o cliente nunca consegue se tornar admin)
create function novo_perfil() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  insert into perfis (id, nome, telefone, email) values (new.id, new.raw_user_meta_data->>'nome', new.raw_user_meta_data->>'telefone', new.email);
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users for each row execute function novo_perfil();

do $$ declare t text; begin
  foreach t in array array['perfis','config','obras','obra_valores','fotos','materiais','colaboradores','adiantamentos','pagamentos','publicacoes','precos'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy admin_tudo on %I for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

create policy ver_proprio on perfis for select using (id = auth.uid());
create policy publico on config for select using (true);
create policy publico on publicacoes for select using (true);
create policy publico on precos for select using (visivel);
create policy ver on obras for select using (portfolio or cliente_id = auth.uid());
create policy ver on fotos for select using (exists (select 1 from obras o where o.id = obra_id and (o.portfolio or o.cliente_id = auth.uid())));

-- libera o acesso às tabelas pela API (quem vê o quê continua controlado pelas políticas acima)
grant usage on schema public to anon, authenticated;
grant select on config, publicacoes, precos, obras, fotos to anon;
grant select, insert, update, delete on perfis, config, obras, obra_valores, fotos, materiais, colaboradores, adiantamentos, pagamentos, publicacoes, precos to authenticated;

-- arquivos: fotos das obras são privadas; o feed é público
insert into storage.buckets (id, name, public) values ('obras','obras',false), ('feed','feed',true);
create policy admin_arquivos on storage.objects for all using (bucket_id in ('obras','feed') and is_admin()) with check (bucket_id in ('obras','feed') and is_admin());
create policy ver_fotos_obra on storage.objects for select using (bucket_id = 'obras' and exists
  (select 1 from public.obras o where o.id::text = (storage.foldername(objects.name))[1] and (o.portfolio or o.cliente_id = auth.uid())));

insert into config values (1, '(41) 98488-0528', '', '');
insert into precos (categoria, servico, unidade, valor) values
 ('Pisos','Cerâmica no piso','m²',43), ('Pisos','Porcelanato até 80x80','m²',58),
 ('Pintura','Látex interna','m²',20), ('Pintura','Látex externa','m²',28),
 ('Alvenaria','Parede de bloco','m²',54), ('Alvenaria','Contrapiso','m²',35),
 ('Reforma completa','Banheiro, cozinha, quarto','',null);

-- DEPOIS de se cadastrar pelo site com o e-mail do dono, rode (trocando o e-mail):
-- update perfis set admin = true where email = 'dono@exemplo.com';
