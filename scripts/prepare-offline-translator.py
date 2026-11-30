"""Prepare Meta's MIT-licensed M2M100 with no repository remote-code execution."""
import os
from pathlib import Path
from ctranslate2.converters import TransformersConverter

path = Path(os.environ.get('CIO_TRANSLATION_MODEL_DIR', '.translation-model'))
if not (path / 'model.bin').exists():
    TransformersConverter(
        'facebook/m2m100_418M', revision='55c2e61', trust_remote_code=False,
        copy_files=['sentencepiece.bpe.model', 'tokenizer_config.json', 'vocab.json', 'special_tokens_map.json'],
    ).convert(str(path), quantization='int8')
