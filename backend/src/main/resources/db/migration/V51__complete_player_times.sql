-- The push duration and the invincible time of the player are always stored. Until now, the editor and the game used these defaults.
UPDATE project
SET player_config = '{"pushDuration": 0.15, "invincibleDuration": 0.8}' || jsonb_strip_nulls(jsonb_build_object(
        'pushDuration', player_config -> 'pushDuration', 'invincibleDuration', player_config -> 'invincibleDuration'))
    || (player_config - ARRAY['pushDuration', 'invincibleDuration'])
WHERE jsonb_typeof(player_config) = 'object'
  AND (COALESCE(player_config -> 'pushDuration', 'null') = 'null' OR COALESCE(player_config -> 'invincibleDuration', 'null') = 'null');
