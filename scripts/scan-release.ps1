# The hosted Windows image can exclude entire drives from Defender by default.
# Only run on the disposable GitHub-hosted build runner.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'This scan requires a GitHub-hosted runner.'
}
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$paths = @("dist/velopack/$version", 'dist/szImageViewer-win32-x64') | Resolve-Path
$scanner = Join-Path $env:ProgramFiles 'Windows Defender/MpCmdRun.exe'
if (!(Test-Path -LiteralPath $scanner) -or !(Get-MpComputerStatus).AntivirusEnabled) {
  throw 'Defender unavailable. Publication blocked.'
}
foreach ($root in ($paths | ForEach-Object { [IO.Path]::GetPathRoot($_.Path) } | Sort-Object -Unique)) {
  if ((Get-MpPreference).ExclusionPath -contains $root) {
    Remove-MpPreference -ExclusionPath $root
  }
}
Set-MpPreference -DisableArchiveScanning $false
if ((Get-MpPreference).DisableArchiveScanning) { throw 'Archive scanning unavailable.' }
Update-MpSignature
foreach ($path in $paths) {
  foreach ($excluded in (Get-MpPreference).ExclusionPath) {
    if ($excluded -and $path.Path.StartsWith($excluded, [StringComparison]::OrdinalIgnoreCase)) {
      throw 'Build directory excluded from scanning.'
    }
  }
  & $scanner -Scan -ScanType 3 -File $path.Path -DisableRemediation
  if ($LASTEXITCODE -ne 0) { throw 'Defender scan failed or found a threat.' }
}
