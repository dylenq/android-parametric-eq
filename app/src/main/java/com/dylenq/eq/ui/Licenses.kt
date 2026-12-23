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

@Composable
internal fun LicensesRow(onClick: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 56.dp)
            .padding(horizontal = 16.dp, vertical = 12.dp).testTag("licenses-row"),
    ) {
        Text("Licenses", style = MaterialTheme.typography.bodyLarge)
        Text(
            "Open source software in Paraband",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

/** Read off the main thread and shown one paragraph per list item, so opening it stays cheap on a slow phone. */
@Composable
internal fun LicensesDialog(onDismiss: () -> Unit) {
    val assets = LocalContext.current.assets
    val paragraphs by produceState(emptyList<String>(), assets) {
        value = withContext(Dispatchers.IO) {
            try {
                assets.open(NOTICES_ASSET).bufferedReader().use { it.readText() }.split("\n\n")
            } catch (_: IOException) {
                listOf("The license notices could not be read. They are at github.com/dylenq/android-parametric-eq.")
            }
        }
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
        title = { Text("Licenses") },
        text = {
            LazyColumn(Modifier.fillMaxWidth().testTag("licenses-text")) {
                items(paragraphs) {
                    Text(it, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 8.dp))
                }
            }
        },
    )
}
