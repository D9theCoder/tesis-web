"""Offline checks for monitoring-profile template selection and crAPI secret masking."""
import os
import unittest
from unittest.mock import patch

from test_bridge_reasoning import bridge


class ProfileTemplateTests(unittest.TestCase):
    def test_crapi_profile_selects_crapi_template_inside_checkout_only(self):
        root = bridge._TESIS_ROOT
        with patch.dict(os.environ, {'TESIS_WEB_PROFILE': 'revised_crapi', 'TESIS_WEB_SOURCE_CONFIG': ''}):
            self.assertEqual(bridge._source_config_path(), root / 'config_crapi.yaml')
        with patch.dict(os.environ, {'TESIS_WEB_PROFILE': 'revised_dvwa', 'TESIS_WEB_SOURCE_CONFIG': ''}):
            self.assertEqual(bridge._source_config_path(), root / 'config.yaml')
        # A declared template outside the checkout, or with another name, is ignored.
        with patch.dict(os.environ, {'TESIS_WEB_PROFILE': 'revised_crapi', 'TESIS_WEB_SOURCE_CONFIG': '/etc/passwd'}):
            self.assertEqual(bridge._source_config_path(), root / 'config_crapi.yaml')
        with patch.dict(os.environ, {'TESIS_WEB_PROFILE': 'unexpected', 'TESIS_WEB_SOURCE_CONFIG': ''}):
            self.assertEqual(bridge._active_profile(), 'legacy_rubric')

    def test_field_specs_resolve_across_checkout_revisions(self):
        self.assertTrue(bridge._all_field_specs())
        self.assertTrue(bridge._form_names())
        self.assertTrue(bridge._field_categories())


class CrapiSecretMaskingTests(unittest.TestCase):
    def test_principal_passwords_and_session_material_are_masked_and_restorable(self):
        jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJzZWxmIn0.c2lnbmF0dXJlLXZhbHVl'
        payload = {
            'benchmark_id': 'crapi',
            'crapi': {'principals': {
                'self': {'email': 'self@crapi.synthetic.invalid', 'password': 'synthetic-self-pass'},
                'foreign': {'email': 'foreign@crapi.synthetic.invalid', 'password': '${CRAPI_FOREIGN_PASSWORD}'},
            }, 'session': {'bearer_jwt': jwt, 'note': jwt}},
        }
        masked, preserved = bridge._mask_yaml_secrets(payload)
        text = repr(masked)
        self.assertNotIn('synthetic-self-pass', text)
        self.assertNotIn(jwt, text)
        # Environment references are not credentials and stay visible for round trips.
        self.assertEqual(masked['crapi']['principals']['foreign']['password'], '${CRAPI_FOREIGN_PASSWORD}')
        restored = bridge._restore_yaml_secrets(masked, preserved)
        self.assertEqual(restored, payload)

    def test_target_summary_reports_principal_roles_without_values(self):
        summary = bridge._target_summary({'benchmark_id': 'crapi', 'target_url': 'http://127.0.0.1:8888',
                                          'crapi': {'principals': {'self': {'password': 'synthetic'}, 'privileged': {}}}})
        self.assertEqual(summary['benchmarkId'], 'crapi')
        self.assertEqual(summary['principals'], [{'role': 'self', 'passwordSet': True}, {'role': 'privileged', 'passwordSet': False}])
        self.assertNotIn('synthetic', repr(summary))

    def test_guardrail_summary_reads_legacy_evasion_only_as_fallback(self):
        self.assertEqual(bridge._guardrail_summary({'guardrail_retry': {'enabled': True}})['source'], 'guardrail_retry')
        legacy = bridge._guardrail_summary({'evasion': {'enabled': True, 'max_retries': 2}})
        self.assertEqual(legacy['source'], 'evasion (read-only legacy)')
        self.assertEqual(legacy['maxRetries'], 2)


if __name__ == '__main__':
    unittest.main()
