$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Invoke-CheckedProgram($Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed ($LASTEXITCODE)" }
}

$python = ".venv/motivo/Scripts/python.exe"
if (!(Test-Path $python)) {
    Invoke-CheckedProgram uv @('venv', '.venv/motivo', '--python', '3.12')
}
Invoke-CheckedProgram uv @('pip','install','--python',$python,'--torch-backend','cpu',
    'https://github.com/facebookresearch/metamotivo/archive/ff8dcc55cf58f766d365ab0be23a021a7e34d53d.zip',
    'https://github.com/facebookresearch/humenv/archive/0548761a19b783c6a3548a14a8c4ea1ca35e94af.zip',
    'torch==2.16.0','tensordict','huggingface-hub','pot','tqdm','kloppy==3.19.1',
    'fsspec[http]==2026.9.0','h5py')

function Save-TrackingFile($Source, $Dest) {
    if (Test-Path $Dest) { return }
    Invoke-CheckedProgram curl.exe @('-fsSL','--retry','2',$Source,'-o',"$Dest.part")
    Move-Item -LiteralPath "$Dest.part" -Destination $Dest
}

New-Item -ItemType Directory -Force data/reference,.venv/weights | Out-Null
$repo = 'https://raw.githubusercontent.com/metrica-sports/sample-data/e706dd506b360d69d9d123d5b8026e7294b13996/data'
foreach ($game in 1,2) {
    foreach ($side in 'Home','Away') {
        Save-TrackingFile "$repo/Sample_Game_$game/Sample_Game_${game}_RawTrackingData_${side}_Team.csv" "data/reference/game$game-$($side.ToLower()).csv"
    }
}
Save-TrackingFile 'https://dataverse.no/api/access/datafile/7965' 'data/reference/sprints.tab'
$source = 'https://huggingface.co/facebook/metamotivo-S-1/resolve/24028c566016c909546124518d4927f0d39c4266'
foreach ($name in 'config.json','model.safetensors') {
    Save-TrackingFile "$source/$name" ".venv/weights/$name"
}
if (!(Test-Path '.venv/weights/sample.npz')) {
    Invoke-CheckedProgram $python @('motivo_buffer.py',"$source/data/buffer_inference_500000.hdf5")
}
