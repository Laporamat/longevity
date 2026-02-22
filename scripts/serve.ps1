$port = $env:PORT
if (-not $port) { $port = 8080 }
$root = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Net.HttpListener
$l = New-Object System.Net.HttpListener
$prefix = "http://localhost:$port/"
$l.Prefixes.Add($prefix)
$l.Start()
Write-Host "StaticServer listening on $prefix root=$root"
while ($true) {
  $ctx = $l.GetContext()
  try {
    $p = $ctx.Request.Url.LocalPath.TrimStart('/')
    if ([string]::IsNullOrEmpty($p)) { $p = 'index.html' }
    $f = Join-Path $root $p
    if (-not (Test-Path $f)) {
      $ctx.Response.StatusCode = 404
      $bytes = [Text.Encoding]::UTF8.GetBytes('Not Found')
      $ctx.Response.OutputStream.Write($bytes,0,$bytes.Length)
      $ctx.Response.Close()
      continue
    }
    $ext = [IO.Path]::GetExtension($f).ToLower()
    switch ($ext) {
      '.html' { $ct = 'text/html' }
      '.js'   { $ct = 'application/javascript' }
      '.css'  { $ct = 'text/css' }
      '.json' { $ct = 'application/json' }
      '.png'  { $ct = 'image/png' }
      '.jpg'  { $ct = 'image/jpeg' }
      '.svg'  { $ct = 'image/svg+xml' }
      default { $ct = 'application/octet-stream' }
    }
    $bytes = [IO.File]::ReadAllBytes($f)
    $ctx.Response.ContentType = $ct
    $ctx.Response.OutputStream.Write($bytes,0,$bytes.Length)
    $ctx.Response.Close()
  } catch {
    try { $ctx.Response.Close() } catch {}
  }
}

