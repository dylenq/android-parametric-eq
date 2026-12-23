package com.dylenq.eq.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** The notices that the licenses of the bundled libraries require (see docs/RELEASING.md). */
internal const val NOTICES_ASSET = "THIRD-PARTY-NOTICES.txt"

/** Same text as PRIVACY.md (scripts/check-docs.sh compares them). Google Play wants it inside the app too. */
internal const val PRIVACY_ASSET = "PRIVACY-POLICY.txt"

@Composable
internal fun LicensesRow(onClick: () -> Unit) = TextRow("Licenses", "Open source software in Paraband", "licenses-row", onClick)

@Composable
internal fun PrivacyRow(onClick: () -> Unit) = TextRow("Privacy policy", "Nothing leaves your phone", "privacy-row", onClick)

@Composable
internal fun LicensesDialog(onDismiss: () -> Unit) = AssetTextDialog(
    "Licenses", NOTICES_ASSET, "The license notices could not be read. They are at github.com/dylenq/paraband.", "licenses-text", onDismiss,
)

@Composable
internal fun PrivacyDialog(onDismiss: () -> Unit) = AssetTextDialog(
    "Privacy policy", PRIVACY_ASSET, "The privacy policy could not be read. It is at github.com/dylenq/paraband.", "privacy-text", onDismiss,
)

@Composable
private fun TextRow(title: String, supporting: String, tag: String, onClick: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 56.dp)
            .padding(horizontal = 16.dp, vertical = 12.dp).testTag(tag),
    ) {
        Text(title, style = MaterialTheme.typography.bodyLarge)
        Text(
            supporting,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

/** Read off the main thread and shown one paragraph per list item, so opening it stays cheap on a slow phone. */
@Composable
private fun AssetTextDialog(title: String, asset: String, fallback: String, tag: String, onDismiss: () -> Unit) {
    val assets = LocalContext.current.assets
    val paragraphs by produceState(emptyList<String>(), assets, asset) {
        value = withContext(Dispatchers.IO) {
            try {
                assets.open(asset).bufferedReader().use { it.readText() }.split("\n\n")
            } catch (_: IOException) {
                listOf(fallback)
            }
        }
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
        title = { Text(title) },
        text = {
            LazyColumn(Modifier.fillMaxWidth().testTag(tag)) {
                items(paragraphs) {
                    Text(it, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 8.dp))
                }
            }
        },
    )
}
