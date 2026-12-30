$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

# dm_control searches the user's data cache before attempting a download.
$cmu = Join-Path $HOME '.dm_control/cmu_2020_dfe3e9e0.h5'
if (!(Test-Path -LiteralPath $cmu)) {
    New-Item -ItemType Directory -Force (Split-Path -Parent $cmu) | Out-Null
    curl.exe -fsSL --retry 2 'https://storage.googleapis.com/dm_control/cmu_2020_dfe3e9e0.h5' -o "$cmu.part"
    if ($LASTEXITCODE) { throw 'CMU motion download failed' }
    if ((Get-FileHash -LiteralPath "$cmu.part").Hash -ne 'dfe3e9e0b08d32960bdafbf89e541339ca8908a9a5e7f4a2c986362890d72863') {
        throw 'Unexpected CMU motions'
    }
    Move-Item -LiteralPath "$cmu.part" -Destination $cmu
}
if ((Get-FileHash -LiteralPath $cmu).Hash -ne 'dfe3e9e0b08d32960bdafbf89e541339ca8908a9a5e7f4a2c986362890d72863') {
    throw 'Unexpected CMU motions'
}
New-Item -ItemType Directory -Force data/weights | Out-Null
$file='data/weights/multiclip_policy.tar.gz'
if (!(Test-Path -LiteralPath $file)) {
  curl.exe -fsSL --retry 2 'https://huggingface.co/microsoft/mocapact-models/resolve/073a9d3b8169939ebb43156ee9377d705ffe2c7e/multiclip_policy.tar.gz' -o "$file.part"
  if ($LASTEXITCODE) {throw 'MoCapAct download failed'}
  if ((Get-FileHash -LiteralPath "$file.part").Hash -ne 'e6cbb57cad7e13f34498fbbd510c5edb76e83e4c1fbd6c47bdcddd77f81e5bd4') {throw 'Unexpected model archive'}
  Move-Item -LiteralPath "$file.part" -Destination $file
}
if ((Get-FileHash -LiteralPath $file).Hash -ne 'e6cbb57cad7e13f34498fbbd510c5edb76e83e4c1fbd6c47bdcddd77f81e5bd4') {throw 'Unexpected multi-clip policy'}
if (!(Test-Path -LiteralPath 'data/weights/multiclip_policy')) {
    tar.exe -xf $file -C data/weights multiclip_policy
    if ($LASTEXITCODE) { throw 'Unable to unpack MoCapAct' }
}
$hashes = @{
    full = '8FBEE45B4CB10DB595CBDDE3CB05A7F025EDF6EAE2E6D65D6B83F17F336617D0'
    locomotion = '7ED328D8FC1CF1F2AF994996FA940E663FA268C01E809419A9C2387C4D3EBD95'
}
foreach ($key in $hashes.Keys) {
    $ckpt = "data/weights/multiclip_policy/$($key)_dataset/model/model.ckpt"
    if ((Get-FileHash -LiteralPath $ckpt).Hash -ne $hashes[$key]) { throw "Unexpected policy $key" }
}
