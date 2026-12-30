$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$python = '.venvs/cut/Scripts/python.exe'
if (!(Test-Path $python)) {
    uv venv --python 3.10 .venvs/cut
    if ($LASTEXITCODE) { throw 'D5 environment creation failed' }
}
if (Test-Path .venvs/cut/Lib/site-packages/gym-0.21.0.dist-info) {
    # uv rejects the legacy Gym extra metadata during environment inspection.
    & $python -m pip install --disable-pip-version-check --no-deps -r requirements-d5.txt
} else {
    uv pip install --python $python --no-deps -r requirements-d5.txt
}
if ($LASTEXITCODE) { throw 'D5 dependencies failed' }
# Gym 0.21's extra requirements need the pinned legacy wheel builder.
& $python -m pip install --disable-pip-version-check --no-build-isolation --no-deps gym==0.21.0 'https://github.com/microsoft/MoCapAct/archive/58bbb0047942708d20abb4fb191e9771de30ea1e.zip'
if ($LASTEXITCODE) { throw 'MoCapAct installation failed' }
& $python -m pip check
if ($LASTEXITCODE) { throw 'Dependency check failed' }
New-Item -ItemType Directory -Force data/weights, reports | Out-Null
$file = 'data/weights/transfer.tar.gz'
if (!(Test-Path $file)) {
    curl.exe -fsSL --retry 2 'https://huggingface.co/microsoft/mocapact-models/resolve/073a9d3b8169939ebb43156ee9377d705ffe2c7e/transfer.tar.gz' -o "$file.part"
    if ($LASTEXITCODE) { throw 'Model download failed' }
    Move-Item -LiteralPath "$file.part" -Destination $file
}
if ((Get-FileHash $file).Hash -ne '777dcf309489293d3c1313f497b6e87c75554ded145fdf406358c11b25c77cc7') {
    throw 'Unexpected MoCapAct transfer archive'
}
tar.exe -xf $file -C data/weights transfer/go_to_target/locomotion_low_level transfer/go_to_target/general_low_level transfer/velocity_control
if ($LASTEXITCODE) { throw 'Model extraction failed' }
