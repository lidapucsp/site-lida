<#
.SYNOPSIS
  Faz o backup do banco do LIDA (Supabase) num arquivo .sql com a data no nome.

.DESCRIPTION
  - Pede a senha do banco na hora (digitacao escondida). NENHUMA senha fica no script.
  - Usa o pg_dump (instale o PostgreSQL, veja docs/backup/GUIA-BACKUP.md).
  - Gera na pasta de saida (fora do repositorio):
      lida-AAAA-MM-DD.sql             esquema + dados (backup completo)
      lida-AAAA-MM-DD-dados.sql       so os dados (para recolocar num projeto novo)
      lida-AAAA-MM-DD-contagens.txt   quantas linhas cada tabela tinha (so numeros, sem dados pessoais)
  - Confere que os arquivos nao estao vazios e que terminam certo, e mostra o tamanho.

.EXAMPLE
  .\scripts\backup\backup-banco.ps1 -Servidor aws-0-sa-east-1.pooler.supabase.com -Usuario postgres.uyzajikvwtejsnljzbuq

.EXAMPLE
  .\scripts\backup\backup-banco.ps1 -Compactar
  (sem parametros ele pergunta o servidor e o usuario; copie-os da tela "Connect" do Supabase)
#>
[CmdletBinding()]
param(
    [string]$Servidor,                       # host da tela Connect > Session pooler
    [string]$Usuario,                        # ex.: postgres.<ref-do-projeto> (pooler) ou postgres (conexao direta)
    [int]$Porta = 5432,                      # 5432 = session pooler / direta. NAO use 6543 (transaction pooler)
    [string]$Banco = 'postgres',
    [string]$PastaSaida = (Join-Path $HOME 'Backups-LIDA'),
    [string[]]$Esquemas = @('public', 'auth', 'storage', 'lida_interno', 'supabase_migrations'),
    [switch]$Compactar,                      # junta tudo num .zip e apaga os .sql soltos
    [switch]$SemSenha,                       # so para teste num banco local sem senha
    [string]$PastaFerramentas                # pasta do pg_dump, se ele nao estiver no PATH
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
    throw "Nao encontrei o '$nome'. Instale o PostgreSQL (so as 'Command Line Tools') - veja o GUIA-BACKUP.md, passo 1."
}

$pgDump = Achar-Ferramenta 'pg_dump'
$psql   = Achar-Ferramenta 'psql'
Write-Host "Ferramenta: $(& $pgDump --version)"

# --- a pasta de saida nunca pode ficar dentro do repositorio (dados pessoais!) ---
# Resolve o caminho real (cobre "..", atalhos/junctions e maiusculas/minusculas). Se a pasta ainda
# nao existe, resolve pelo primeiro ancestral que existe e junta o resto.
function Resolver-Caminho([string]$caminho) {
    $completo = [System.IO.Path]::GetFullPath($caminho).TrimEnd('\')
    $resto = @()
    $atual = $completo
    while ($atual -and -not (Test-Path -LiteralPath $atual)) {
        $resto = @((Split-Path $atual -Leaf)) + $resto
        $atual = Split-Path $atual -Parent
    }
    if (-not $atual) { return $completo }
    $item = Get-Item -LiteralPath $atual -Force
    $real = $item.FullName
    try {
        $alvo = $item.ResolveLinkTarget($true)   # .NET 6+ (PowerShell 7); no 5.1 nao existe
        if ($alvo) { $real = $alvo.FullName }
    } catch { }
    foreach ($r in $resto) { $real = Join-Path $real $r }
    return $real.TrimEnd('\')
}
$raizRepo = Resolver-Caminho (Join-Path $PSScriptRoot '..\..')
$saidaCompleta = Resolver-Caminho $PastaSaida
if ($saidaCompleta -ieq $raizRepo -or $saidaCompleta.StartsWith($raizRepo + '\', [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "A pasta de saida ($saidaCompleta) esta dentro do repositorio. Escolha outra, fora dele."
}
New-Item -ItemType Directory -Force -Path $saidaCompleta | Out-Null

if (-not $Servidor) { $Servidor = Read-Host 'Servidor (host da tela Connect do Supabase)' }
if (-not $Usuario)  { $Usuario  = Read-Host 'Usuario (ex.: postgres.xxxxxxxx)' }
if (-not $Servidor -or -not $Usuario) { throw 'Servidor e usuario sao obrigatorios.' }
if ($Porta -eq 6543) { throw 'A porta 6543 (transaction pooler) nao serve para backup. Use 5432 (session pooler).' }

$data = Get-Date -Format 'yyyy-MM-dd'
$base = Join-Path $saidaCompleta "lida-$data"
$arqCompleto = "$base.sql"
$arqDados    = "$base-dados.sql"
$arqContagem = "$base-contagens.txt"

$senhaAntiga = $env:PGPASSWORD
try {
    if (-not $SemSenha) {
        $segura = Read-Host 'Senha do banco (nao aparece enquanto voce digita)' -AsSecureString
        $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura)
        try { $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    }
    $env:PGCONNECT_TIMEOUT = '20'
    $env:PGCLIENTENCODING = 'UTF8'

    $esq = $Esquemas | ForEach-Object { "--schema=$_" }
    $comum = @('-h', $Servidor, '-p', $Porta, '-U', $Usuario, '-d', $Banco, '--no-owner', '--encoding=UTF8') + $esq

    Write-Host "1/3 Esquema + dados -> $arqCompleto"
    & $pgDump @comum '--file' $arqCompleto
    if ($LASTEXITCODE -ne 0) { throw "pg_dump falhou (codigo $LASTEXITCODE). Confira servidor, usuario, senha e a versao do pg_dump." }

    Write-Host "2/3 So dados -> $arqDados"
    # tabelas de controle que um projeto Supabase novo ja traz preenchidas ficam de fora (evita chave duplicada)
    $semControle = @('--exclude-table-data=auth.schema_migrations', '--exclude-table-data=storage.migrations', '--exclude-table-data=supabase_migrations.*')
    & $pgDump @comum '--data-only' @semControle '--file' $arqDados
    if ($LASTEXITCODE -ne 0) { throw "pg_dump (dados) falhou (codigo $LASTEXITCODE)." }

    Write-Host "3/3 Contagem de linhas por tabela -> $arqContagem"
    $consulta = @"
select n.nspname || '.' || c.relname || E'\t' ||
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and n.nspname = any (string_to_array('$($Esquemas -join ',')', ','))
order by 1
"@
    $linhas = & $psql -X -t -A -h $Servidor -p $Porta -U $Usuario -d $Banco -c $consulta
    if ($LASTEXITCODE -ne 0) { throw 'Nao consegui contar as linhas das tabelas.' }
    Set-Content -Path $arqContagem -Value $linhas -Encoding UTF8
}
catch {
    foreach ($f in $arqCompleto, $arqDados, $arqContagem) { if (Test-Path $f) { Remove-Item $f -Force } }
    throw
}
finally {
    if ($null -eq $senhaAntiga) { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue } else { $env:PGPASSWORD = $senhaAntiga }
}

# --- conferencias ---
function Conferir-Dump([string]$arq) {
    $info = Get-Item $arq
    if ($info.Length -lt 1024) { throw "$arq esta vazio ou pequeno demais ($($info.Length) bytes)." }
    $fs = [System.IO.File]::OpenRead($arq)
    try {
        $tam = [Math]::Min(2048, $fs.Length)
        $null = $fs.Seek(-$tam, 'End')
        $buf = New-Object byte[] $tam
        $null = $fs.Read($buf, 0, $tam)
    } finally { $fs.Dispose() }
    if ([Text.Encoding]::UTF8.GetString($buf) -notmatch 'PostgreSQL database dump complete') {
        throw "$arq nao termina com a marca de dump completo: o backup foi cortado."
    }
    return $info.Length
}
function Formatar-Tamanho([long]$b) { if ($b -ge 1MB) { '{0:N2} MB' -f ($b / 1MB) } else { '{0:N1} KB' -f ($b / 1KB) } }

$t1 = Conferir-Dump $arqCompleto
$t2 = Conferir-Dump $arqDados
if ((Get-Item $arqContagem).Length -eq 0) { throw 'O arquivo de contagens ficou vazio.' }
$ntab = @(Get-Content $arqContagem).Count
$semDados = @(Get-Content $arqContagem | Where-Object { ($_ -split "`t")[1] -ne '0' }).Count

Write-Host ''
Write-Host 'Conferencias OK:' -ForegroundColor Green
Write-Host ("  {0}  {1}" -f (Split-Path $arqCompleto -Leaf), (Formatar-Tamanho $t1))
Write-Host ("  {0}  {1}" -f (Split-Path $arqDados -Leaf), (Formatar-Tamanho $t2))
Write-Host ("  {0} tabelas contadas, {1} com pelo menos uma linha" -f $ntab, $semDados)

if ($Compactar) {
    $zip = "$base.zip"
    if (Test-Path $zip) { Remove-Item $zip -Force }
    Compress-Archive -Path $arqCompleto, $arqDados, $arqContagem -DestinationPath $zip
    if ((Get-Item $zip).Length -lt 1024) { throw 'O .zip ficou vazio; os arquivos .sql foram mantidos.' }
    Remove-Item $arqCompleto, $arqDados, $arqContagem -Force
    Write-Host ("  Compactado: {0}  {1}" -f $zip, (Formatar-Tamanho (Get-Item $zip).Length)) -ForegroundColor Green
    $final = $zip
} else {
    $final = $arqCompleto
}

Write-Host ''
Write-Host 'PROXIMOS PASSOS (veja o GUIA-BACKUP.md):' -ForegroundColor Yellow
Write-Host '  1. Rode scripts\backup\testar-restauracao.ps1 para provar que este backup restaura.'
Write-Host '  2. Compacte com SENHA (7-Zip) e copie para a pasta restrita do Drive do LIDA.'
Write-Host '  3. Anote no REGISTRO-BACKUPS.md.'
Write-Host "Arquivo principal: $final"
