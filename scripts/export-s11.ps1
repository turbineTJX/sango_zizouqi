#Requires -Version 7.0
param(
    [Parameter(Mandatory, Position=0)][string]$Source,
    [Parameter(Position=1)][string]$Destination,
    [switch]$NoExcel,
    [switch]$DataOnly
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
if (!$Destination) {
    $Destination = Join-Path (Split-Path -Parent $repo) ("outputs\S11-" + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
}
$Destination = [IO.Path]::GetFullPath($Destination)
$Source = (Resolve-Path -LiteralPath $Source).Path
$runtime = Join-Path $HOME '.cache\codex-runtimes\codex-primary-runtime\dependencies'
$python = Join-Path $runtime 'python\python.exe'
$node = Join-Path $runtime 'node\bin\node.exe'
if (!(Test-Path -LiteralPath $python)) { $python = (Get-Command python.exe).Source }
if (!(Test-Path -LiteralPath $node)) { $node = (Get-Command node.exe).Source }
& $python -X utf8 "$PSScriptRoot\export-s11.py" $Source $Destination
if ($LASTEXITCODE) { throw '剧本数据导出失败。请核对目录、版本及输出位置。' }
Write-Host "CSV 和 JSON 已导出到 $Destination"
$errorsFound = @()
if (!$NoExcel) {
    try {
        $modules = Join-Path $runtime 'node\node_modules'
        if (!(Test-Path -LiteralPath "$modules\@oai\artifact-tool")) { throw '未找到本机 Codex 表格运行库' }
        $work = Join-Path $repo '.local\s11-workbook'
        New-Item -ItemType Directory -Force -Path $work | Out-Null
        if (!(Test-Path -LiteralPath "$work\node_modules")) {
            New-Item -ItemType Junction -Path "$work\node_modules" -Target $modules | Out-Null
        }
        Copy-Item -LiteralPath "$PSScriptRoot\s11-workbook.mjs","$PSScriptRoot\s11-aptitudes.mjs","$PSScriptRoot\s11-life.mjs","$PSScriptRoot\s11-dynasties.mjs" -Destination $work
        Write-Host '正在生成带筛选的 Excel 总表，请稍候。'
        & $node --max-old-space-size=5600 "$work\s11-workbook.mjs" $Destination
        if ($LASTEXITCODE) { throw 'Excel 导出失败' }
    } catch { $errorsFound += $_.Exception.Message }
}
if (!$DataOnly) {
    try {
        & $node "$PSScriptRoot\convert-s11.mjs" $Destination
        if ($LASTEXITCODE) { throw '游戏剧本转换失败' }
    } catch { $errorsFound += $_.Exception.Message }
}
if ($errorsFound.Count) { throw ($errorsFound -join '。') }
Write-Host "导出完成  $Destination"
