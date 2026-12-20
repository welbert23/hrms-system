<?php
/*
 * Copy this file to config.local.php and fill in your own values.
 * Never commit config.local.php - it holds the database password
 * and the token signing secret.
 */
return [
    'db_host' => '127.0.0.1',
    'db_name' => 'hrms_main',
    'db_user' => 'hrms_app',
    'db_pass' => 'CHANGE_ME',
    'secret'  => 'CHANGE_ME_TO_A_LONG_RANDOM_STRING',

    // Only flip this to true for a one-time import of old browser data
    // from a file:// page. Keep it false in normal use.
    'allow_file_origin' => false,

    // Session lifetime in hours (1-72).
    'token_ttl_hours' => 8,

    // Allowed browser origins in addition to localhost/127.0.0.1.
    // Add your GitHub Pages / tunnel URL here when you publish the SPA.
    'extra_origins' => [],
];
