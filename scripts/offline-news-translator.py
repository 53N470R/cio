"""Translate public queued text locally; no network calls or database credentials."""
import json
import os
import sys
import html
import re
from decimal import Decimal


def protect_numbers(text):
    """Keep literal numeric evidence out of the model's paraphrasing path."""
    text = html.unescape(text)
    values = {}
    powers = {'万亿': 12, '萬億': 12, '亿': 8, '億': 8, '万': 4, '萬': 4, '억': 8, '만': 4, '조': 12}
    if 'ZXQNUM' in text.upper():
        raise ValueError('Reserved marker in input')
    def protect(match):
        value, unit = match.group(1), match.group(2)
        if unit:
            value = format(Decimal(value.replace(',', '')) * (Decimal(10) ** powers[unit]), 'f').rstrip('0').rstrip('.') if '.' in value else str(int(value.replace(',', '')) * 10 ** powers[unit])
        marker = 'ZXQNUM' + str(len(values)) + 'QXZ'
        values[marker] = value
        return marker
    protected = re.sub(r'([+-]?\d+(?:[.,٫٬]\d+)*)(?:\s*(万亿|萬億|亿|億|万|萬|억|만|조))?', protect, text)
    def restore(output):
        for marker, value in values.items():
            if len(re.findall(re.escape(marker), output, flags=re.I)) != 1:
                raise ValueError('Missing or duplicate numeric marker')
            output = re.sub(re.escape(marker), lambda _: value, output, flags=re.I)
        if 'ZXQNUM' in output.upper():
            raise ValueError('Unresolved numeric marker')
        return output
    return protected, restore


def main():
    import ctranslate2
    from transformers import M2M100Tokenizer
    from langid.langid import LanguageIdentifier, model
    path = os.environ.get('CIO_TRANSLATION_MODEL_DIR', '.translation-model')
    tokenizer = M2M100Tokenizer.from_pretrained(path, local_files_only=True)
    translator = ctranslate2.Translator(path, compute_type='int8', intra_threads=4, inter_threads=1)
    identifier = LanguageIdentifier.from_modelstring(model, norm_probs=True)
    print(json.dumps({'ready': True}), flush=True)
    for line in sys.stdin:
        batch = json.loads(line)
        completed = []
        tasks = []
        source_batch = []
        for row in batch:
            hint = row.get('original_language')
            if hint not in tokenizer.lang_code_to_id:
                hint = None
            detected, confidence = identifier.classify(row['headline'] + ' ' + row['summary'])
            language = hint or detected
            if language not in tokenizer.lang_code_to_id or (not hint and confidence < 0.90):
                continue
            if language == 'en':
                completed.append(dict(id=row['id'], language='en', headline=row['headline'], summary=row['summary']))
                continue
            tokenizer.src_lang = language
            texts = [row['headline']] + ([row['summary']] if row['summary'] else [])
            try:
                protected = [protect_numbers(text) for text in texts]
            except (ValueError, ArithmeticError):
                continue
            sources = [tokenizer.convert_ids_to_tokens(tokenizer.encode(text)) for text, _restore in protected]
            if any(len(source) > 1000 for source in sources):
                continue  # Never silently truncate news evidence.
            tasks.append((row, language, len(source_batch), len(sources), [restore for _text, restore in protected]))
            source_batch.extend(sources)
        if source_batch:
            translated = translator.translate_batch(source_batch, target_prefix=[[tokenizer.lang_code_to_token['en']]] * len(source_batch), beam_size=3, max_decoding_length=512, max_batch_size=16)
            for row, language, start, count, restorers in tasks:
                output = [tokenizer.decode(tokenizer.convert_tokens_to_ids(result.hypotheses[0][1:]), skip_special_tokens=True) for result in translated[start:start + count]]
                try:
                    output = [restore(text) for restore, text in zip(restorers, output)]
                except ValueError:
                    continue
                completed.append(dict(id=row['id'], language=language, headline=output[0], summary=output[1] if len(output) > 1 else ''))
        print(json.dumps({'items': completed}), flush=True)


if __name__ == '__main__':
    main()
