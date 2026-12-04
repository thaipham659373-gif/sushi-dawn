param([switch]$BackendOnly)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
$runtimeFolder=Join-Path $projectRoot '.run'
New-Item -ItemType Directory -Force -Path $runtimeFolder | Out-Null
function Test-Port([string]$hostname,[int]$port){$client=[Net.Sockets.TcpClient]::new();try{$task=$client.ConnectAsync($hostname,$port);if(-not $task.Wait(1500)){return $false};return $client.Connected}catch{return $false}finally{$client.Dispose()}}
$nodePath=(Get-Command node).Source
$started=@()
if(-not(Test-Port '127.0.0.1' 4000)){
 $process=Start-Process -FilePath $nodePath -ArgumentList @('--import','tsx','src/server.ts') -WorkingDirectory (Join-Path $projectRoot 'apps/backend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimeFolder 'backend.out.log') -RedirectStandardError (Join-Path $runtimeFolder 'backend.err.log')
 $started+=@{service='backend';pid=$process.Id;port=4000}
}
if(-not $BackendOnly -and -not(Test-Port 'localhost' 3000)){
 $nextCli=Join-Path $projectRoot 'node_modules/next/dist/bin/next'
 $process=Start-Process -FilePath $nodePath -ArgumentList @($nextCli,'dev','--hostname','localhost','--port','3000') -WorkingDirectory (Join-Path $projectRoot 'apps/frontend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimeFolder 'frontend.out.log') -RedirectStandardError (Join-Path $runtimeFolder 'frontend.err.log')
 $started+=@{service='frontend';pid=$process.Id;port=3000}
}
$started|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $runtimeFolder ('started-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'.json')) -Encoding utf8
$started|ConvertTo-Json -Depth 4
