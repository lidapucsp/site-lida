<#
.SYNOPSIS
  Prova que o backup funciona: restaura o dump mais recente num PostgreSQL LOCAL descartavel
  e compara a contagem de linhas de cada tabela com a que o backup anotou.

.DESCRIPTION
  - NAO toca no Supabase. Cria um servidor temporario na sua maquina (porta 54330) e apaga no fim.
  - Procura o lida-AAAA-MM-DD.sql (ou .zip) mais recente na pasta de backups.
  - Se o arquivo estiver compactado COM SENHA (7-Zip), extraia antes e aponte -Arquivo para o .sql.

.EXAMPLE
  .\scripts\backup\testar-restauracao.ps1
  .\scripts\backup\testar-restauracao.ps1 -Arquivo D:\copia\lida-2026-12-22.sql
#>
[CmdletBinding()]
param(
    [string]$PastaBackups = (Join-Path $HOME 'Backups-LIDA'),
    [string]$Arquivo,                        # um dump especifico (.sql ou .zip); se omitido, pega o mais recente
    [int]$Porta = 54330,
    [string]$PastaFerramentas,               # pasta com initdb/pg_ctl/psql, se nao estiverem no PATH
    [switch]$Manter                          # nao apaga o servidor temporario no fim (para olhar o banco)
)

$ErrorActionPreference = 'Stop'

function Achar-Ferramenta([string]$nome) {
    if ($PastaFerramentas) {
        $c = Join-Path $PastaFerramentas "$nome.exe"
        if (Test-Path $c) { return $c }
    }
    $cmd = Get-Command $nome -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $achados = Get-ChildItem "$env:ProgramFiles\PostgreSQL\*\bin\$nome.exe" -ErrorAction SilentlyContinue |
        Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending
    if ($achados) { return $achados[0].FullName }
    throw "Nao encontrei o '$nome'. Instale o PostgreSQL - veja o GUIA-BACKUP.md, passo 1."
}
$initdb = Achar-Ferramenta 'initdb'
$pgctl  = Achar-Ferramenta 'pg_ctl'
$psql   = Achar-Ferramenta 'psql'

# --- escolhe o dump ---
if (-not $Arquivo) {
    if (-not (Test-Path $PastaBackups)) { throw "Pasta de backups nao existe: $PastaBackups" }
    $cand = Get-ChildItem $PastaBackups -File |
        Where-Object { $_.Name -match '^lida-\d{4}-\d{2}-\d{2}(\.sql|\.zip)$' } |
        Sort-Object Name -Descending
    if (-not $cand) { throw "Nenhum lida-AAAA-MM-DD.sql ou .zip em $PastaBackups. Rode o backup-banco.ps1 antes." }
    $Arquivo = $cand[0].FullName
}
if (-not (Test-Path $Arquivo)) { throw "Arquivo nao encontrado: $Arquivo" }
Write-Host "Backup a testar: $Arquivo ($('{0:N2}' -f ((Get-Item $Arquivo).Length / 1MB)) MB)"

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("lida-restauracao-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $tmp | Out-Null
$iniciado = $false
$env:PGCLIENTENCODING = 'UTF8'
$env:PGOPTIONS = '-c client_min_messages=warning'
$env:PGCONNECT_TIMEOUT = '20'

try {
    $dump = $Arquivo
    $contagemEsperada = $null
    if ($Arquivo -like '*.zip') {
        Expand-Archive -Path $Arquivo -DestinationPath (Join-Path $tmp 'zip')
        $dump = (Get-ChildItem (Join-Path $tmp 'zip') -Filter 'lida-*.sql' | Where-Object { $_.Name -notlike '*-dados.sql' } | Select-Object -First 1).FullName
        $contagemEsperada = (Get-ChildItem (Join-Path $tmp 'zip') -Filter '*-contagens.txt' | Select-Object -First 1).FullName
    } else {
        $c = [IO.Path]::ChangeExtension($Arquivo, $null).TrimEnd('.') + '-contagens.txt'
        if (Test-Path $c) { $contagemEsperada = $c }
    }
    if (-not $dump) { throw 'Nao achei o .sql dentro do .zip.' }
    if (-not $contagemEsperada) { Write-Warning 'Sem arquivo de contagens ao lado do dump: so vou mostrar as contagens, sem comparar.' }

    Write-Host "Criando servidor PostgreSQL temporario (porta $Porta)..."
    & $initdb -D (Join-Path $tmp 'dados') -U postgres -A trust -E UTF8 --no-locale | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'initdb falhou.' }
    Write-Verbose 'initdb ok'
    $ctl = Start-Process -FilePath $pgctl -NoNewWindow -PassThru `
        -RedirectStandardOutput (Join-Path $tmp 'pgctl.out') -RedirectStandardError (Join-Path $tmp 'pgctl.err') `
        -ArgumentList @('-D', "`"$(Join-Path $tmp 'dados')`"", '-o', "`"-p $Porta -c listen_addresses=127.0.0.1`"", '-l', "`"$(Join-Path $tmp 'servidor.log')`"", '-w', 'start')
    $null = $ctl.Handle; $ctl.WaitForExit()   # sem -Wait: ele esperaria o servidor inteiro encerrar
    if ($ctl.ExitCode -ne 0) { throw "Nao consegui iniciar o servidor temporario (porta $Porta ocupada?). Veja $tmp\servidor.log" }
    $iniciado = $true

    $p = @('-X', '-q', '-h', '127.0.0.1', '-p', $Porta, '-U', 'postgres', '-d', 'postgres')

    # papeis que o Supabase tem e o dump menciona (permissoes e regras de acesso)
    $papeis = 'anon', 'authenticated', 'service_role', 'authenticator', 'supabase_auth_admin',
              'supabase_storage_admin', 'supabase_admin', 'dashboard_user', 'pgbouncer', 'supabase_realtime_admin'
    $lista = ($papeis | ForEach-Object { "'$_'" }) -join ','
    & $psql @p -c "do `$`$ declare r text; begin foreach r in array array[$lista] loop if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if; end loop; end `$`$" | Out-Null

    Write-Host 'Restaurando o dump...'
    $log = Join-Path $tmp 'restauracao.log'
    $proc = Start-Process -FilePath $psql -NoNewWindow -Wait -PassThru -RedirectStandardError $log `
        -RedirectStandardOutput (Join-Path $tmp 'saida.log') `
        -ArgumentList (($p + @('-v', 'ON_ERROR_STOP=0', '-f', "`"$dump`"")) -join ' ')
    $erros = @(Get-Content $log -ErrorAction SilentlyContinue | Where-Object { $_ -match 'ERROR' -and $_ -notmatch 'schema "public" already exists' })   # esse e inofensivo: o servidor novo ja nasce com 'public'
    if ($erros.Count -gt 0) {
        Write-Warning "$($erros.Count) erro(s) durante a restauracao (os primeiros):"
        $erros | Select-Object -First 10 | ForEach-Object { Write-Host "   $_" }
    } else {
        Write-Host 'Restauracao sem nenhum erro.' -ForegroundColor Green
    }

    $esquemas = 'public,auth,storage,lida_interno,supabase_migrations'
    $consulta = @"
select n.nspname || '.' || c.relname || E'\t' ||
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and n.nspname = any (string_to_array('$esquemas', ','))
order by 1
"@
    $obtido = @(& $psql @p -t -A -c $consulta)
    if ($obtido.Count -eq 0) { throw 'FALHA: o banco restaurado nao tem nenhuma tabela. Este backup NAO serve.' }

    $mapaObtido = @{}
    foreach ($l in $obtido) { $k, $v = $l -split "`t"; $mapaObtido[$k] = $v }

    $problemas = 0
    if ($contagemEsperada) {
        $mapaEsp = [ordered]@{}
        foreach ($l in (Get-Content $contagemEsperada)) { if ($l.Trim()) { $k, $v = $l -split "`t"; $mapaEsp[$k] = $v } }
        Write-Host ''
        Write-Host ('{0,-48} {1,10} {2,10}  {3}' -f 'Tabela', 'Backup', 'Restaurado', 'Situacao')
        foreach ($k in $mapaEsp.Keys) {
            $rest = $mapaObtido[$k]
            if ($null -eq $rest) { $sit = 'FALTA TABELA'; $problemas++ }
            elseif ($rest -ne $mapaEsp[$k]) { $sit = 'DIFERENTE'; $problemas++ }
            else { $sit = 'ok' }
            $cor = if ($sit -eq 'ok') { 'Gray' } else { 'Red' }
            Write-Host ('{0,-48} {1,10} {2,10}  {3}' -f $k, $mapaEsp[$k], $rest, $sit) -ForegroundColor $cor
        }
    } else {
        $mapaObtido.GetEnumerator() | Sort-Object Name | ForEach-Object { Write-Host ('{0,-48} {1,10}' -f $_.Name, $_.Value) }
    }

    Write-Host ''
    if ($problemas -eq 0 -and $erros.Count -eq 0) {
        Write-Host "RESTAURACAO TESTADA COM SUCESSO ($($mapaObtido.Count) tabelas conferidas). Anote a data no REGISTRO-BACKUPS.md." -ForegroundColor Green
    } elseif ($problemas -eq 0) {
        Write-Host "Contagens batem ($($mapaObtido.Count) tabelas), mas houve $($erros.Count) aviso(s)/erro(s) acima. Leia-os: erros so de papel/extensao do Supabase costumam ser inofensivos; erro em tabela nao." -ForegroundColor Yellow
    } else {
        Write-Host "ATENCAO: $problemas tabela(s) nao bateram. Nao confie neste backup; faca outro." -ForegroundColor Red
        $global:LASTEXITCODE = 1
    }
}
finally {
    if ($iniciado -and -not $Manter) { $parar = Start-Process -FilePath $pgctl -NoNewWindow -PassThru -ArgumentList @('-D', "`"$(Join-Path $tmp 'dados')`"", '-m', 'immediate', 'stop') -RedirectStandardOutput (Join-Path $env:TEMP 'lida-pgctl-stop.out'); $parar.WaitForExit() }
    if ($Manter) { Write-Host "Servidor mantido em $tmp (porta $Porta). Para parar: pg_ctl -D `"$tmp\dados`" stop" }
    else { Start-Sleep -Milliseconds 500; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
