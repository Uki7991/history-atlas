# Локальный статический сервер для атласа: tools/serve.ps1 [-Port 8766] [-Root <папка>] [-Dev]
# -Dev включает POST /__save?name=<файл> (сохраняет тело запроса в корень; только для разработки)
param([int]$Port = 8766, [string]$Root = (Split-Path -Parent $PSScriptRoot), [switch]$Dev)
$Root = [IO.Path]::GetFullPath($Root).TrimEnd('\')
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8';
  '.json'='application/json; charset=utf-8'; '.svg'='image/svg+xml'; '.png'='image/png'; '.woff2'='font/woff2';
  '.xml'='application/xml; charset=utf-8'; '.txt'='text/plain; charset=utf-8'; '.ico'='image/x-icon'; '.mp4'='video/mp4' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
Write-Host "Serving $Root on http://localhost:$Port/"
while ($l.IsListening) {
  $c = $l.GetContext(); $rq = $c.Request; $rs = $c.Response
  try {
    $p = [Uri]::UnescapeDataString($rq.Url.AbsolutePath)
    if ($Dev -and $rq.HttpMethod -eq 'POST' -and $p -eq '/__save') {
      $name = [IO.Path]::GetFileName($rq.QueryString['name'])
      if (-not $name) { throw 'no name' }
      $ms = New-Object IO.MemoryStream; $rq.InputStream.CopyTo($ms)
      [IO.File]::WriteAllBytes((Join-Path $Root $name), $ms.ToArray())
      $rs.StatusCode = 200; $rs.AddHeader('Access-Control-Allow-Origin', '*')
      Write-Host "saved $name ($($ms.Length) bytes)"
    } else {
      if ($p.EndsWith('/')) { $p = $p + 'index.html' }   # как Cloudflare: /story/mongol/ → story/mongol/index.html
      elseif (-not [IO.Path]::HasExtension($p)) { $p = $p + '.html' }   # как Cloudflare: /map → map.html
      $f = [IO.Path]::GetFullPath((Join-Path $Root $p.TrimStart('/').Replace('/', '\')))
      if (-not ($f.StartsWith($Root + '\', [StringComparison]::OrdinalIgnoreCase))) { $rs.StatusCode = 403 }
      elseif (-not [IO.File]::Exists($f)) { $rs.StatusCode = 404 }
      else {
        $ext = [IO.Path]::GetExtension($f).ToLower()
        $rs.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
        $b = [IO.File]::ReadAllBytes($f)
        $rs.ContentLength64 = $b.Length
        if ($rq.HttpMethod -ne 'HEAD') { $rs.OutputStream.Write($b, 0, $b.Length) }
      }
    }
  } catch { $rs.StatusCode = 500 }
  finally { $rs.Close() }
}
